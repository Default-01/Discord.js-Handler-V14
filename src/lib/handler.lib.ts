import SQLite from "better-sqlite3";
import { Client, Collection, GatewayIntentBits } from "discord.js";
import { Kysely, MysqlDialect, SqliteDialect } from "kysely";
import { createPool } from "mysql2";
import config from "../../config.json";
import type { BotConfigType } from "../schemas/config.schema";
import type { Database } from "../types/db.types";
import { Logger } from "./utils.lib";

export class Handler {
	public botClient: Client;

	constructor(botClient: Client) {
		this.botClient = botClient;
	}

	async main(): Promise<void> {
		// Create a new Discord client instance with specified intents
		this.botClient = new Client({
			intents: [
				GatewayIntentBits.Guilds,
				GatewayIntentBits.GuildMembers,
				GatewayIntentBits.GuildMessages,
				GatewayIntentBits.MessageContent,
			],
			partials: [],
		});

		// Initialize the bot client with configuration and collections
		this.botClient.config = config as unknown as BotConfigType;
		this.botClient.commands = new Collection();
		this.botClient.events = new Collection();
		this.botClient.contexts = new Collection();
		this.botClient.components = new Collection();
		this.botClient.modals = new Collection();
		this.botClient.intervals = new Collection();
	}

	async database(): Promise<Kysely<Database>> {
		let dialect: MysqlDialect | SqliteDialect;

		// initialize the database
		if (this.botClient.config.database_enabled) {
			// initialize mysql database connection
			dialect = new MysqlDialect({
				pool: createPool({
					host: this.botClient.config.database_host,
					port: this.botClient.config.database_port,
					user: this.botClient.config.database_user,
					password: this.botClient.config.database_password,
					database: this.botClient.config.database_name,
					connectionLimit: 10,
				}),
			});
		} else {
			// initialize sqlite database connection
			dialect = new SqliteDialect({
				database: new SQLite("database.sqlite"), // Use a file path instead of ":memory:" to persist data!
			});
		}

		return new Kysely<Database>({
			dialect,
		});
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
