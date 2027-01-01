/* Which Firebase project the app uses. This is not a password: every web page that uses Firebase shows it.
   database.rules.json is what keeps the bookings private. */
window.SETUP = {
  section: 'reservationsTest', // the records of this app. The name is from when it was the testing copy: changing it would make the app look empty
  lastNumber: 9000,
  firebase: {
    apiKey: 'AIzaSyAK9k2eyKoFu0tFf2wQJA8GU2DKhuUKo88',
    authDomain: 'seasons-holidays-reservation.firebaseapp.com',
    databaseURL: 'https://seasons-holidays-reservation-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'seasons-holidays-reservation',
    messagingSenderId: '156842783562',
    appId: '1:156842783562:web:e6216953f9a098b88447b3',
  },
};
