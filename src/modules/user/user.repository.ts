import { ClientSession } from "mongoose";
import { UserModel } from "./user.model.js";
import type { CreateUserRepoType, User } from "./user.types.js";
import { hashPassword } from "@/config/bcrypt.js";
import { AppError } from "@/config/app-error.js";

class UserRepository {
  async findByEmail(email: string) {
    return UserModel.findOne({
      email,
      deletedAt: null,
    }).select("+password");
  }

  async create(data: CreateUserRepoType, session?: ClientSession) {
    return UserModel.create([data], { session });
  }

  async findById(id: string) {
    return UserModel.findById(id);
  }

  async updatePasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ) {
    return UserModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          passwordResetTokenHash: tokenHash,
          passwordResetExpiresAt: expiresAt,
        },
      },
      { new: true },
    );
  }

  async savePasswordAndDeleteToken(
    userId: string,
    email: string,
    password: string,
    tokenHashed: string,
  ) {
    const hashedPassword = await hashPassword(password);

    const user = await UserModel.findOneAndUpdate(
      {
        _id: userId,
        email: email,
        passwordResetTokenHash: tokenHashed,
        passwordResetExpiresAt: { $gt: new Date() },
      },
      {
        $set: {
          password: hashedPassword,
        },
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetExpiresAt: 1,
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!user) {
      throw new AppError(
        403,
        "Invalid or expired reset link. Please request a new one.",
      );
    }

    return user;
  }
}

export const userRepository = new UserRepository();
