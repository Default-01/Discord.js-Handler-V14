import { Client, Collection, GatewayIntentBits } from "discord.js";
import { config } from "dotenv";
import type { BotConfigType } from "./schemas/config.schema";

// Load environment variables from .env file
config();
