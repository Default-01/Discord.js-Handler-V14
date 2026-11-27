import type { Client } from "discord.js";
import config from "../../config.json";
import { Logger } from "./utils";

export class Handler {
  public botClient: Client;

  constructor(botClient: Client) {
    this.botClient = botClient;
  }

  async main(): Promise<void> {
    // load modules
    //
  }

  private async login() {
    try {
      // Log in the bot using the token from the config file
      await this.botClient.login(config.bot_token);
      // Log a message indicating successful login
      Logger({ message: "Bot logged in successfully.", level: "info" });
    } catch (_error) {
      // Log an error message if login fails
      Logger({ message: "Error logging in the bot.", level: "error" });
    }
  }
}
