import { IsNotEmpty, IsString, MinLength } from 'class-validator';

/**
 * For Firebase phone auth: the frontend sends a Firebase ID token
 * after the user verifies the OTP client-side with Firebase.
 */
export class FirebasePhoneTokenDto {
  @IsString()
  @IsNotEmpty({ message: 'Firebase ID token is required' })
  firebaseIdToken: string;
}

export class FirebasePhoneResetPasswordDto extends FirebasePhoneTokenDto {
  @IsString()
  @MinLength(6, { message: 'New password must be at least 6 characters long' })
  newPassword: string;
}
