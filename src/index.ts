import { Client, Collection, GatewayIntentBits } from "discord.js";
import { config } from "dotenv";

// Load environment variables from .env file
config();

// Create a new Discord client instance with specified intents
const botClient = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [],
});

botClient.commands = new Collection();
botClient.events = new Collection();
botClient.contexts = new Collection();
botClient.components = new Collection();
botClient.modals = new Collection();
botClient.intervals = new Collection();

export { botClient };
