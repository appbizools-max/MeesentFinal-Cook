// SMS Gateway Service for Meesent
// Provider: smslogin.co

export const SMS_CONFIG = {
  BASE_URL: 'https://smslogin.co/v3/api.php',
  USERNAME: 'MEESENT',
  API_KEY: '43f2a1c3a60c510bf021',
  SENDER_ID: 'MESENT',
  // Approved DLT Template ID
  TEMPLATE_ID: '1777179397005652377',
  // Test Credentials
  TEST_PHONE: '8374062188',
  TEST_PHONES: ['8374062188', '837406188'],
  TEST_OTPS: ['123', '1234'],
};

class SMSService {
  /**
   * Check if a phone number is the configured test number
   */
  isTestNumber(phone: string): boolean {
    const cleaned = (phone || '').replace(/[^0-9]/g, '');
    const digits = cleaned.length > 10 ? cleaned.slice(-10) : cleaned;
    return digits === SMS_CONFIG.TEST_PHONE || SMS_CONFIG.TEST_PHONES.includes(digits);
  }
  /**
   * Check if the provided OTP is valid for the test number
   */
  isTestOTP(phone: string, otp: string): boolean {
    if (!this.isTestNumber(phone)) return false;
    const cleanOtp = (otp || '').trim();
    return SMS_CONFIG.TEST_OTPS.includes(cleanOtp);
  }

  /**
   * Generate a random 4-digit OTP (from 0000 to 9999)
   */
  generateOTP(): string {
    const num = Math.floor(Math.random() * 10000);
    return num.toString().padStart(4, '0');
  }

  /**
   * Send SMS OTP via smslogin.co GET API
   */
  async sendOTP(phoneNumber: string, otp: string): Promise<boolean> {
    const cleaned = (phoneNumber || '').replace(/[^0-9]/g, '');
    const tenDigits = cleaned.length > 10 ? cleaned.slice(-10) : cleaned;

    // For test numbers, bypass external dispatch and keep default 1234 for testing
    if (this.isTestNumber(tenDigits)) {
      console.log(`[SMSService] Test number ${tenDigits} detected. Default test OTP is 1234.`);
      return true;
    }

    const recipientMobile = `91${tenDigits}`;
    const message = `Dear Customer, your OTP is ${otp}. Please use it to complete your mobile number verification. Do not share this OTP with anyone.\n\nMEESENT Local Needs and Jobs – App Login OTP Verification.`;

    const queryParams: Record<string, string> = {
      username: SMS_CONFIG.USERNAME,
      apikey: SMS_CONFIG.API_KEY,
      senderid: SMS_CONFIG.SENDER_ID,
      mobile: recipientMobile,
      message: message,
    };

    if (SMS_CONFIG.TEMPLATE_ID && SMS_CONFIG.TEMPLATE_ID.trim().length > 0) {
      queryParams.templateid = SMS_CONFIG.TEMPLATE_ID.trim();
    }

    const queryString = Object.keys(queryParams)
      .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(queryParams[key])}`)
      .join('&');

    const requestUrl = `${SMS_CONFIG.BASE_URL}?${queryString}`;

    console.log(`[SMSService] Sending 4-digit OTP to mobile: ${recipientMobile}`);

    try {
      const response = await fetch(requestUrl, {
        method: 'GET',
      });

      const responseText = await response.text();
      console.log('[SMSService] Response from SMS gateway:', responseText);

      // Verify response status and payload content
      if (!response.ok || responseText.toLowerCase().includes('error')) {
        console.warn(`[SMSService] Gateway returned error: ${responseText}`);
        throw new Error(`SMS Gateway Error: ${responseText}`);
      }

      return true;
    } catch (error: any) {
      console.error('[SMSService] Failed to send SMS:', error);
      // Surface the error message
      throw error;
    }
  }
}

export default new SMSService();

