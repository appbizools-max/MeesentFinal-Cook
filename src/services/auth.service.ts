import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import smsService, { SMS_CONFIG } from './sms.service';

interface OTPRecord {
  otp: string;
  expiresAt: number;
}

class AuthService {
  private auth = getAuth();
  private confirmationResult: any = null;
  private otpCache = new Map<string, OTPRecord>();

  // Store and retrieve confirmation result
  setConfirmationResult(result: any) {
    this.confirmationResult = result;
  }

  getConfirmationResult() {
    return this.confirmationResult;
  }

  /**
   * Helper to clean phone numbers to 10 digits
   */
  private getTenDigits(phone: string): string {
    const digitsOnly = (phone || '').replace(/[^0-9]/g, '');
    return digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
  }

  /**
   * Send 4-Digit OTP via Custom SMS API
   */
  async sendOTP(phoneNumber: string, recaptchaVerifier?: any): Promise<any> {
    try {
      const tenDigits = this.getTenDigits(phoneNumber);
      if (!tenDigits || tenDigits.length !== 10) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      // Check account deletion retention period
      try {
        const digitsOnly = (phoneNumber || '').replace(/[^0-9]/g, '');
        const [deletedDocWithCode, deletedDocTen] = await Promise.all([
          getDoc(doc(db, 'deleted_accounts', digitsOnly)),
          getDoc(doc(db, 'deleted_accounts', tenDigits)),
        ]);

        if ((deletedDocWithCode && deletedDocWithCode.exists()) || (deletedDocTen && deletedDocTen.exists())) {
          throw new Error('Your account is currently scheduled for deletion. Please wait for the retention period to complete.');
        }
      } catch (checkErr: any) {
        if (checkErr.message && checkErr.message.includes('deletion')) {
          throw checkErr;
        }
        console.warn('[AuthService] deleted_accounts check transient warning:', checkErr?.message || checkErr);
      }

      const isTest = smsService.isTestNumber(tenDigits);
      let otpCode = '';

      if (isTest) {
        // Test account configuration: Default OTP is 1234 for testing
        otpCode = '1234';
        console.log(`[AuthService] Test number detected: ${tenDigits}. Default OTP is 1234.`);
      } else {
        // Generate random 4-digit code (0000 - 9999)
        otpCode = smsService.generateOTP();
        console.log(`[AuthService] Generated 4-digit OTP for ${tenDigits}: ${otpCode}`);

        // Dispatch via SMS Gateway API
        await smsService.sendOTP(tenDigits, otpCode);
      }

      // Store in memory cache (valid for 10 minutes)
      const expiresAt = Date.now() + 10 * 60 * 1000;
      this.otpCache.set(tenDigits, { otp: otpCode, expiresAt });

      // Also persist to Firestore for resilience across app state changes (non-blocking)
      try {
        await setDoc(doc(db, 'otp_verifications', tenDigits), {
          otp: otpCode,
          expiresAt,
          updatedAt: serverTimestamp(),
        });
      } catch (fsErr) {
        console.warn('[AuthService] Could not cache OTP in Firestore:', fsErr);
      }

      const confirmation = {
        phoneNumber: `+91${tenDigits}`,
        tenDigits,
        isTest,
        createdAt: Date.now(),
      };

      this.setConfirmationResult(confirmation);
      return confirmation;
    } catch (error: any) {
      console.error('[AuthService] Error sending OTP:', error);
      throw error;
    }
  }

  /**
   * Verify 4-Digit OTP and authenticate with Firebase
   */
  async verifyOTP(confirmationOrPhone: any, otpInput: string, rawPhone?: string) {
    try {
      const inputCode = (otpInput || '').trim();
      if (!inputCode) {
        throw new Error('Please enter the OTP.');
      }

      // Extract phone number from parameter or confirmation result
      let phoneString = '';
      if (typeof confirmationOrPhone === 'string') {
        phoneString = confirmationOrPhone;
      } else if (confirmationOrPhone && confirmationOrPhone.phoneNumber) {
        phoneString = confirmationOrPhone.phoneNumber;
      } else if (confirmationOrPhone && confirmationOrPhone.tenDigits) {
        phoneString = confirmationOrPhone.tenDigits;
      } else if (rawPhone) {
        phoneString = rawPhone;
      } else if (this.confirmationResult && this.confirmationResult.phoneNumber) {
        phoneString = this.confirmationResult.phoneNumber;
      }

      const tenDigits = this.getTenDigits(phoneString);
      if (!tenDigits || tenDigits.length !== 10) {
        throw new Error('Unable to identify mobile number. Please go back and request OTP again.');
      }

      // 1. Verify OTP
      const isTest = smsService.isTestNumber(tenDigits);
      let isValid = false;

      if (isTest) {
        // Accept both 123 and 1234 for test number
        isValid = smsService.isTestOTP(tenDigits, inputCode);
      } else {
        // Check memory cache first
        const cached = this.otpCache.get(tenDigits);
        if (cached) {
          if (Date.now() > cached.expiresAt) {
            this.otpCache.delete(tenDigits);
            throw new Error('OTP has expired. Please tap "Resend code" to get a new code.');
          }
          if (cached.otp === inputCode) {
            isValid = true;
          }
        }

        // If not matched from memory, check Firestore backup
        if (!isValid) {
          try {
            const otpSnap = await getDoc(doc(db, 'otp_verifications', tenDigits));
            if (otpSnap && otpSnap.exists()) {
              const data = otpSnap.data();
              if (data && data.otp === inputCode) {
                if (data.expiresAt && Date.now() > data.expiresAt) {
                  throw new Error('OTP has expired. Please request a new code.');
                }
                isValid = true;
              }
            }
          } catch (snapErr: any) {
            console.warn('[AuthService] Firestore OTP verification lookup notice:', snapErr?.message || snapErr);
          }
        }
      }

      if (!isValid) {
        throw new Error('Wrong OTP entered. Please check the code and try again.');
      }

      // Clear verified OTP
      this.otpCache.delete(tenDigits);
      deleteDoc(doc(db, 'otp_verifications', tenDigits)).catch(() => {});

      // 2. Authenticate user into Firebase Auth seamlessly
      // Generate deterministic credentials bound to the verified phone number
      const internalEmail = `user_${tenDigits}@meesent.app`;
      const internalPassword = `Meesent#Auth#${tenDigits}#2026!`;

      let user: any = null;

      try {
        const cred = await signInWithEmailAndPassword(this.auth, internalEmail, internalPassword);
        user = cred.user;
      } catch (signInErr: any) {
        const errCode = signInErr?.code || '';
        if (
          errCode === 'auth/user-not-found' ||
          errCode === 'auth/invalid-credential' ||
          errCode === 'auth/wrong-password' ||
          errCode === 'auth/invalid-login'
        ) {
          try {
            const createCred = await createUserWithEmailAndPassword(this.auth, internalEmail, internalPassword);
            user = createCred.user;
          } catch (createErr: any) {
            if (createErr?.code === 'auth/email-already-in-use') {
              const retryCred = await signInWithEmailAndPassword(this.auth, internalEmail, internalPassword);
              user = retryCred.user;
            } else {
              console.warn('[AuthService] Create user warning, fallback to anonymous auth:', createErr);
              const anonCred = await signInAnonymously(this.auth);
              user = anonCred.user;
            }
          }
        } else {
          // If email/password is restricted, fallback to anonymous auth so app always logs in
          console.warn('[AuthService] Email/password sign in warning, fallback to anonymous:', signInErr);
          const anonCred = await signInAnonymously(this.auth);
          user = anonCred.user;
        }
      }

      if (!user) {
        throw new Error('Authentication failed. Please try again.');
      }

      const formattedPhoneNumber = `+91${tenDigits}`;

      // 3. Check or create user profile document in Firestore
      let userDoc: any = null;
      try {
        userDoc = await getDoc(doc(db, 'users', user.uid));
      } catch (docErr: any) {
        console.warn('[AuthService] Firestore user lookup notice:', docErr?.message || docErr);
      }

      if (!userDoc || !userDoc.exists()) {
        // Check if an existing profile exists with this phone number from previous sessions
        let existingProfileData: any = null;
        try {
          const usersRef = collection(db, 'users');
          const q = query(usersRef, where('phoneNumber', 'in', [formattedPhoneNumber, tenDigits]));
          const snap = await getDocs(q);
          if (!snap.empty) {
            existingProfileData = snap.docs[0].data();
          }
        } catch (searchErr) {
          console.warn('[AuthService] Existing profile query notice:', searchErr);
        }

        const newUserData: any = {
          ...(existingProfileData || {}),
          userId: user.uid,
          phoneNumber: formattedPhoneNumber,
          lastLogin: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (!existingProfileData) {
          newUserData.registrationDate = serverTimestamp();
          newUserData.userType = 'regular';
          newUserData.isActive = true;
          newUserData.isSuspended = false;
          newUserData.subscriptionPlan = {
            planId: 'none',
            status: 'inactive',
            startDate: null,
          };
          newUserData.seekerPlanActive = true;
          newUserData.seekerPlanExpiry = new Date('2099-12-31T23:59:59.000Z');
          newUserData.seekerPlan = 'lifetime_free';
          newUserData.createdAt = serverTimestamp();
        }

        await setDoc(doc(db, 'users', user.uid), newUserData, { merge: true });
        return { user, isNewUser: !existingProfileData };
      } else {
        // Update last login timestamp and phone number
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            phoneNumber: formattedPhoneNumber,
            lastLogin: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr: any) {
          console.warn('[AuthService] Firestore update lastLogin notice:', updateErr?.message || updateErr);
        }

        return { user, isNewUser: false };
      }
    } catch (error: any) {
      console.error('[AuthService] Error verifying OTP:', error);
      throw new Error(error.message || 'Invalid OTP');
    }
  }

  // Sign out
  async signOut() {
    try {
      await this.auth.signOut();
      this.confirmationResult = null;
    } catch (error) {
      console.error('[AuthService] Error signing out:', error);
      throw error;
    }
  }

  // Get current user
  getCurrentUser() {
    return this.auth.currentUser;
  }

  // Listen to auth state changes
  onAuthStateChanged(callback: (user: any) => void) {
    return this.auth.onAuthStateChanged(callback);
  }
}

export default new AuthService();
