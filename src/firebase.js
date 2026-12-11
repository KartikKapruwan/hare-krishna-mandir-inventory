// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import { getAnalytics } from 'firebase/analytics';
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: 'AIzaSyAXun5fWnRCdxZw8kXDjUBu3L6Pa0Uo2ZY',
  authDomain: 'hare-krishna-mandir-inventory.firebaseapp.com',
  projectId: 'hare-krishna-mandir-inventory',
  storageBucket: 'hare-krishna-mandir-inventory.firebasestorage.app',
  messagingSenderId: '954658068337',
  appId: '1:954658068337:web:ad3f2ddd356d8c930688d0',
  measurementId: 'G-Y67XPGKEVE',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const auth = getAuth(app);
export const db = getFirestore(app);
