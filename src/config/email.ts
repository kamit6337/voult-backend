import nodemailer, { SendMailOptions } from "nodemailer";
import { env } from "./env.js";
import { AppError } from "@/shared/errors/app-error.js";

// Set up nodemailer transporter
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: env.MY_GMAIL_ID,
    pass: env.MY_GMAIL_PASSWORD,
  },
});

// Render HTML template with dynamic OTP
//   const htmlTemplate = await ejs.renderFile(path.join("views", "otp.ejs"), {
//     otpUrl,
//   });

export const sendEmail = async (email_to: string, html: string) => {
  // Set up email options
  const mailOptions: SendMailOptions = {
    from: `Voult ${env.MY_GMAIL_ID}`,
    to: email_to,
    subject: "Your Reset Password Link for verification",
    html,
  };

  // Send email
  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      throw new AppError(404, "Error sending Email");
    }
    return { message: "Email sent successfully", info };
  });
};
