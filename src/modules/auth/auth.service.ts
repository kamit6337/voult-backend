import mongoose from "mongoose";
import { userRepository } from "../user/user.repository.js";
import { AppError } from "@/config/app-error.js";
import {
  LoginRequestType,
  RegisterRequestType,
  SignInRequestType,
  SignUpRequestType,
} from "./auth.request.js";
import { generateOtp } from "@/utils/generateOtp.js";
import { comparePassword, hashPassword } from "@/config/bcrypt.js";
import { VerifyOTPServiceType } from "./auth.types.js";
import { authRepository } from "./auth.repository.js";
import { sessionService } from "./session.service.js";
import { decrypt, encrypt } from "@/config/encrypt.js";
import { env } from "@/config/env.js";
import { htmlTemplate } from "@/config/html_template.js";
import { sendEmail } from "@/config/email.js";
import { hashToken } from "@/config/token.js";

type AuthHeader = {
  ipAddress: string | undefined;
  userAgent: string | undefined;
};

type Token_Forgot_Password = {
  id: string;
  email: string;
  iat: number;
  exp: number;
};

export class AuthService {
  async newPassword(token: string, email: string, password: string) {
    const decryptObj = decrypt<Token_Forgot_Password>(token);

    const now = Date.now();

    if (now > decryptObj.exp) {
      throw new AppError(403, "Expired. Please try again");
    }

    if (email !== decryptObj.email) {
      throw new AppError(403, "Invalid Data. Please try again");
    }

    const tokenHash = hashToken(token);

    await userRepository.savePasswordAndDeleteToken(
      decryptObj.id,
      decryptObj.email,
      password,
      tokenHash,
    );

    return "Successfully updated password";
  }

  async forgotPassword(email: string) {
    const user = await userRepository.findByEmail(email);

    if (!user) {
      throw new AppError(401, "Invalid email or password");
    }

    const now = Date.now();

    // MARK: GENERATE TOKEN BASED ON USER ID AND ITS EMAIL
    const token = encrypt<Token_Forgot_Password>({
      id: user._id.toString(),
      email: user.email,
      iat: now,
      exp: now + 15 * 60 * 1000, // 15 minutes
    });

    // CREATE HASH TOKEN FROM GENERATED TOKEN AND SAVED INTO DB
    const tokenHash = hashToken(token);

    await userRepository.updatePasswordResetToken(
      user._id.toString(),
      tokenHash,
      new Date(now + 15 * 60 * 1000),
    );

    // CREATE A LINK TO RESET PASSWORD
    const otpUrl = new URL(`${env.CORS_ORIGIN}/createNewPassword`);

    otpUrl.searchParams.set("token", token);
    otpUrl.searchParams.set("email", user.email);

    // const otpUrl = `${env.CORS_ORIGIN}/createNewPassword?token=${token}&email=${email}`;

    const template = await htmlTemplate.otp(otpUrl.toString());

    await sendEmail(user.email, template);

    return "Successfully send link to Email";
  }

  async signin(body: SignInRequestType & AuthHeader) {
    const user = await userRepository.findByEmail(body.email);

    if (!user || !user.password) {
      throw new AppError(401, "Invalid email or password");
    }

    const isVerifyPassword = await comparePassword(
      body.password,
      user.password,
    );

    if (!isVerifyPassword) throw new AppError(404, "Wrong password provided");

    // CREATE SESSION UPON VERIFY LOGIN
    const result = await sessionService.accessAndRefreshToken({
      email: user.email,
      userId: user._id,
      ipAddress: body.ipAddress,
      userAgent: body.userAgent,
    });

    return result;
  }

  async signup(body: SignUpRequestType & AuthHeader) {
    console.log("BODY", body);

    const findUser = await userRepository.findByEmail(body.email);

    if (findUser) {
      throw new AppError(404, "Already Sign Up.");
    }

    const { email, firstName, lastName, ipAddress, userAgent, password } = body;

    // CREATE USER AND SESSION
    const result = await sessionService.createUserAndAccessAndRefreshToken(
      {
        firstName,
        lastName,
        email,
        isEmailVerified: true,
        password,
      },
      userAgent,
      ipAddress,
    );

    return result;
  }

  async login(body: LoginRequestType) {
    const { email } = body;

    const findUser = await userRepository.findByEmail(email);

    if (!findUser) {
      throw new AppError(404, "Sign Up first.");
    }

    const otp = generateOtp();

    await this.sendOTP(findUser.email, otp);

    return {
      userId: findUser._id.toString(),
      otp: await hashPassword(otp),
    };
  }

  async register(body: RegisterRequestType) {
    const existingUser = await userRepository.findByEmail(body.email);

    if (existingUser) {
      throw new AppError(400, "Email already exists");
    }

    const otp = generateOtp();

    await this.sendOTP(body.email, otp);

    return {
      otp: await hashPassword(otp),
    };
  }

  async resendOTP(email: string) {
    const otp = generateOtp();
    await this.sendOTP(email, otp);

    return {
      otp: await hashPassword(otp),
    };
  }

  private async sendOTP(email: string, otp: string) {}

  async verifyOTP({
    otp,
    hashedOTP,
    cookie,
    userAgent,
    ipAddress,
  }: VerifyOTPServiceType) {
    const isOTPVerified = await comparePassword(otp, hashedOTP);

    if (!isOTPVerified) {
      throw new AppError(404, "Wrong OTP provided. Please provide correct OTP");
    }

    const dataType = cookie.type;

    if (dataType === "login") {
      const { userId, email } = cookie;

      // CREATE NEW SESSION UPON LOGIN
      const result = await sessionService.accessAndRefreshToken({
        email,
        userId: new mongoose.Types.ObjectId(userId),
        ipAddress,
        userAgent,
      });

      return result;
    }

    const { email, firstName, lastName } = cookie;

    // CREATE USER AND SESSION
    const result = await sessionService.createUserAndAccessAndRefreshToken(
      {
        firstName,
        lastName,
        email,
        isEmailVerified: true,
        password: null,
      },
      userAgent,
      ipAddress,
    );

    return result;
  }

  async logoutFromAllSession(userId: string) {
    await authRepository.deleteAllSessionByUserId(userId);

    return "All Session Deleted";
  }
}

export const authService = new AuthService();
