/* The data. Every change is one numbered entry in the table; the whole tree is those entries played in order, kept in memory and
   now and then written to the bucket as a whole, so a fresh start only plays the newest entries. A number can be used only once,
   so two people saving at the same moment can never overwrite each other: the second one is checked again on the new data. */
import { DynamoDBClient, PutItemCommand, QueryCommand } from '@aws-sdk/client-dynamodb';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { gzipSync, gunzipSync } from 'node:zlib';
import { put, parts } from './rules.mjs';

const TABLE = process.env.TABLE, BUCKET = process.env.BUCKET, EVERY = Number(process.env.SNAP_EVERY) || 100, PART = 300000, KEEP = 500;
const db = new DynamoDBClient({}), s3 = new S3Client({ forcePathStyle: !!process.env.AWS_ENDPOINT_URL });
const zip = (o) => gzipSync(JSON.stringify(o)), unzip = (b) => JSON.parse(gunzipSync(b));
/* v: the newest number; from: recent holds every change after this number; rids: which requests are already saved. */
let S = null;
const N = (n) => ({ N: String(n) }), T = (s) => ({ S: s });

async function* rows(k, after) {
  let next; do {
    const r = await db.send(new QueryCommand({ TableName: TABLE, ConsistentRead: true, KeyConditionExpression: 'k = :k AND v > :v', ExpressionAttributeValues: { ':k': T(k), ':v': N(after) }, ExclusiveStartKey: next }));
    yield* r.Items || []; next = r.LastEvaluatedKey;
  } while (next);
}
async function start() {
  const r = await db.send(new QueryCommand({ TableName: TABLE, ConsistentRead: true, KeyConditionExpression: 'k = :k', ExpressionAttributeValues: { ':k': T('snap') }, ScanIndexForward: false, Limit: 1 }));
  const p = (r.Items || [])[0]; if (!p) return { root: null, v: 0, from: 0, snap: 0, recent: [], rids: new Map() };
  const o = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: p.key.S })), d = unzip(Buffer.from(await o.Body.transformToByteArray()));
  return { root: d.root, v: d.v, from: d.v, snap: d.v, recent: [], rids: new Map(d.rids) };
}
function play(v, list, rid) {
  let root = S.root; for (const [p, x] of list) root = put(root, parts(p), x);
  S.root = root; S.v = v; S.recent.push([v, list]); if (rid) S.rids.set(rid, v);
  while (S.recent.length > KEEP) S.from = S.recent.shift()[0];
  while (S.rids.size > KEEP) S.rids.delete(S.rids.keys().next().value);
}
/* The newest data, also what other copies of this program have saved. */
export async function fresh() {
  if (!S) { const s = await start(); if (!S) S = s; }
  for await (const i of rows('log', S.v)) {
    const v = Number(i.v.N); if (v !== S.v + 1) continue;
    let d = i.d && i.d.B; if (!d) { const l = []; for await (const x of rows(i.parts.S, -1)) l.push(x.d.B); d = Buffer.concat(l); }
    if (v === S.v + 1) play(v, unzip(d), i.rid && i.rid.S);
  }
  return S;
}
/* make(root) gives the changes, or throws when they are refused. rid names the request, so one that is sent twice is saved once. */
export async function commit(rid, by, make) {
  for (let i = 0; i < 25; i++) {
    const s = await fresh(); if (rid && s.rids.has(rid)) return s;
    const list = make(s.root), v = s.v + 1, d = zip(list), item = { k: T('log'), v: N(v), at: N(Date.now()), by: T(by), ...(rid ? { rid: T(rid) } : {}) };
    if (d.length <= PART) item.d = { B: d };
    else { const id = `part#${v}#${rid || Math.random().toString(36).slice(2)}`; for (let j = 0; j * PART < d.length; j++) await db.send(new PutItemCommand({ TableName: TABLE, Item: { k: T(id), v: N(j), d: { B: d.subarray(j * PART, (j + 1) * PART) } } })); item.parts = T(id); }
    try { await db.send(new PutItemCommand({ TableName: TABLE, Item: item, ConditionExpression: 'attribute_not_exists(k)' })); } catch (e) {
      if (e.name !== 'ConditionalCheckFailedException') throw e;
      await new Promise((y) => setTimeout(y, Math.random() * 40 * (i + 1))); continue;
    }
    if (S.v + 1 === v) play(v, list, rid); else await fresh();
    if (S.v - S.snap >= EVERY) await snap().catch((e) => console.error('The whole copy could not be written', e));
    return S;
  }
  throw Object.assign(new Error('Too many people are saving at once. Try again.'), { status: 503 });
}
async function snap() {
  const v = S.v, key = `state/${String(v).padStart(12, '0')}.json.gz`;
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: zip({ v, root: S.root, rids: [...S.rids] }) }));
  await db.send(new PutItemCommand({ TableName: TABLE, Item: { k: T('snap'), v: N(v), key: T(key) } })); S.snap = v;
}
/* For the tests: as if the program had just been started. */
export const forget = () => { S = null; };
