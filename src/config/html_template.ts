import ejs from "ejs";
import path from "path";

class HTML_Template {
  async otp(click_string: string) {
    const htmlTemplate = await ejs.renderFile(
      path.join("src", "views", "otp.ejs"),
      {
        otpUrl: click_string,
      },
    );

    return htmlTemplate;
  }
}

export const htmlTemplate = new HTML_Template();
