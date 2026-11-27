import { readdir } from "node:fs/promises";
import SQLite from "better-sqlite3";
import {
	ActivityType,
	type ApplicationCommandDataResolvable,
	ApplicationCommandType,
	type Client,
	Collection,
	Events,
	InteractionType,
	type PresenceStatusData,
} from "discord.js";
import { Kysely, MysqlDialect, SqliteDialect } from "kysely";
import { createPool } from "mysql2";
import config from "../../config.json";
import { type BotConfigType, configSchema } from "../schemas/config.schema";
import type { Database } from "../types/db.types";
import type {
	BotCommand,
	BotComponent,
	BotContext,
	BotEvent,
	BotInterval,
	BotModal,
} from "../types/handler.types";
import { Logger } from "../utils/logger";

export class Handler {
	public botClient: Client;

	constructor(botClient: Client) {
		this.botClient = botClient;
	}

	async main(): Promise<void> {
		// Validate the configuration file
		await this.validateConfig();

		// Load all modules
		await this.modules();

		// Log in the bot
		await this.login();

		// Register interaction handlers
		await this.registerModules();

		// Update bot presence
		await this.updatePresence();
	}

	private async database(): Promise<Kysely<Database>> {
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
			if (!config.general_bot_token || config.general_bot_token.trim() === "") {
				Logger({
					message: "Bot token is missing or invalid.",
					level: "ERROR",
				});
				process.exit(1);
			}
			// Log in the bot using the token from the config file
			await this.botClient.login(config.general_bot_token);
			// Log a message indicating successful login
			Logger({
				message: `Bot logged in successfully as ${this.botClient.user?.username}!`,
				level: "SUCCESS",
			});
		} catch (_error) {
			// Log an error message if login fails
			Logger({ message: "Error logging in the bot.", level: "ERROR" });
		}
	}

	private async modules() {
		// Initialize the bot client with configuration and collections
		this.botClient.config = config as unknown as BotConfigType;
		this.botClient.commands = new Collection();
		this.botClient.events = new Collection();
		this.botClient.contexts = new Collection();
		this.botClient.components = new Collection();
		this.botClient.modals = new Collection();
		this.botClient.intervals = new Collection();
		this.botClient.db = await this.database();

		// Load bot modules (commands, events, contexts, components, modals, intervals)
		Promise.all([
			this.loadEvents(),
			this.loadCommands(),
			this.loadContexts(),
			this.loadComponents(),
			this.loadModals(),
			this.loadIntervals(),
		]);
	}

	private async loadEvents() {
		const eventFiles = await readdir("./src/modules/events");
		// loop through all the files in the events folder
		for (const file of eventFiles) {
			// require the event file
			const eventFile = await import(`../modules/events/${file}`);
			const { default: event } = eventFile as { default: BotEvent };
			if (!event?.enabled) continue;
			// if the event is enabled, add it to the client
			if (event.once) this.botClient.once(event.type, event.run);
			else this.botClient.on(event.type, event.run);
			// add the event to the client
			this.botClient.events.set(event.name, event);
		}
		// log the number of events loaded
		if (this.botClient.events.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.events.size} event(s)`,
			});
	}

	private async loadCommands() {
		const commandFiles = await readdir("./src/modules/commands");
		// loop through all the files in the commands folder
		for (const file of commandFiles) {
			// require the command file
			const commandFile = await import(`../modules/commands/${file}`);
			const { default: command } = commandFile as { default: BotCommand };
			if (!command?.enabled) continue;
			// add the command to the client
			this.botClient.commands.set(command.name, command);
		}
		// log the number of commands loaded
		if (this.botClient.commands.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.commands.size} command(s)`,
			});
	}

	private async loadContexts() {
		const contextFiles = await readdir("./src/modules/contexts");
		// loop through all the files in the contexts folder
		for (const file of contextFiles) {
			// require the context file
			const contextFile = await import(`../modules/contexts/${file}`);
			const { default: context } = contextFile as { default: BotContext };
			if (!context?.enabled) continue;
			// add the context to the client
			this.botClient.contexts.set(context.name, context);
		}
		// log the number of contexts loaded
		if (this.botClient.contexts.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.contexts.size} context(s)`,
			});
	}

	private async loadComponents() {
		const componentFiles = await readdir("./src/modules/components");
		// loop through all the files in the components folder
		for (const file of componentFiles) {
			// require the component file
			const componentFile = await import(`../modules/components/${file}`);
			const { default: component } = componentFile as {
				default: BotComponent;
			};
			if (!component?.enabled) continue;
			// add the component to the client
			this.botClient.components.set(component.customId, component);
		}
		// log the number of components loaded
		if (this.botClient.components.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.components.size} component(s)`,
			});
	}

	private async loadModals() {
		const modalFiles = await readdir("./src/modules/modals");
		// loop through all the files in the modals folder
		for (const file of modalFiles) {
			// require the modal file
			const modalFile = await import(`../modules/modals/${file}`);
			const { default: modal } = modalFile as { default: BotModal };
			if (!modal?.enabled) continue;
			// add the modal to the client
			this.botClient.modals.set(modal.customId, modal);
		}
		// log the number of modals loaded
		if (this.botClient.modals.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.modals.size} modal(s)`,
			});
	}

	private async loadIntervals() {
		const intervalFiles = await readdir("./src/modules/intervals");
		// loop through all the files in the intervals folder
		for (const file of intervalFiles) {
			// require the interval file
			const intervalFile = await import(`../modules/intervals/${file}`);
			const { default: interval } = intervalFile as { default: BotInterval };
			if (!interval?.enabled) continue;

			if (interval.immediate && !interval.once) interval.run(this.botClient);
			if (interval.once) interval.run(this.botClient);
			else setInterval(interval.run, interval.interval, this.botClient);
			// add the interval to the client
			this.botClient.intervals.set(interval.name, interval);
		}
		// log the number of intervals loaded
		if (this.botClient.intervals.size)
			Logger({
				level: "INFO",
				message: `Loaded ${this.botClient.intervals.size} interval(s)`,
			});
	}

	private async updatePresence(): Promise<void> {
		this.botClient.once(
			Events.ClientReady,
			async (readyClient: Client<true>) => {
				const { config, commands, contexts } = this.botClient;

				// Safely resolve presence status and activity
				const validStatuses: PresenceStatusData[] = [
					"online",
					"idle",
					"dnd",
					"invisible",
				];
				const status: PresenceStatusData = validStatuses.includes(
					config.presence_status as PresenceStatusData,
				)
					? (config.presence_status as PresenceStatusData)
					: "online";

				const activityType = config.presence_type
					? ActivityType[
							config.presence_type as unknown as keyof typeof ActivityType
						]
					: undefined;

				readyClient.user.setPresence({
					status,
					activities: config.presence_activity
						? [
								{
									name: config.presence_activity,
									type:
										typeof activityType === "number"
											? activityType
											: ActivityType.Playing,
								},
							]
						: [],
				});

				// Only update username if it actually changed (avoids Discord's strict rate limits)
				if (
					config.presence_username &&
					readyClient.user.username !== config.presence_username
				) {
					try {
						await readyClient.user.setUsername(config.presence_username);
					} catch (error) {
						Logger({
							level: "INFO",
							message: `Failed to update bot username: ${error instanceof Error ? error.message : String(error)}`,
						});
					}
				}

				// Register slash commands and context menus with error handling
				const applicationCommands: ApplicationCommandDataResolvable[] = [
					...[...commands.values()].map(
						(cmd) => cmd as ApplicationCommandDataResolvable,
					),
					...[...contexts.values()].map(
						(ctx) => ctx as ApplicationCommandDataResolvable,
					),
				];

				try {
					await readyClient.application.commands.set(applicationCommands);
					Logger({
						level: "INFO",
						message: `Registered ${commands.size} command(s) and ${contexts.size} context menu(s)`,
					});
				} catch (error) {
					Logger({
						level: "ERROR",
						message: `Failed to register application commands: ${error instanceof Error ? error.message : String(error)}`,
					});
				}
			},
		);
	}

	private async registerModules(): Promise<void> {
		// Listen for the interactionCreate event
		this.botClient.on(Events.InteractionCreate, async (interaction) => {
			switch (interaction.type) {
				// Handle Application Commands
				case InteractionType.ApplicationCommand: {
					const command =
						this.botClient.commands.get(interaction.commandName) ||
						this.botClient.contexts.get(interaction.commandName);
					if (!command) return;
					if (interaction.commandType === ApplicationCommandType.ChatInput)
						return (command as BotCommand).run(
							this.botClient,
							interaction,
							interaction.options,
						);
					if (
						interaction.commandType === ApplicationCommandType.User ||
						interaction.commandType === ApplicationCommandType.Message
					)
						return (command as BotContext).run(this.botClient, interaction);
					return;
				}
				// Handle Application Command Autocomplete
				case InteractionType.ApplicationCommandAutocomplete: {
					const command = this.botClient.commands.get(interaction.commandName);
					if (!command) return;
					return command.autocomplete(interaction);
				}
				// Handle Message Components
				case InteractionType.MessageComponent: {
					const component = this.botClient.components.find((component) =>
						interaction.customId.startsWith(component.customId),
					);
					if (!component) return;
					return component.run(
						this.botClient,
						interaction,
						interaction.customId
							.slice(component.customId.length + 1)
							.split("_"),
					);
				}
				// Handle Modal Submits
				case InteractionType.ModalSubmit: {
					const modal = this.botClient.modals.find((modal) =>
						interaction.customId.startsWith(modal.customId),
					);
					if (!modal) return;
					return modal.run(this.botClient, interaction, interaction.fields);
				}
				default: {
					break;
				}
			}
		});
	}

	public async validateConfig(): Promise<void> {
		const result = configSchema.safeParse(config);
		if (result.success) return;

		Logger({
			message:
				"Invalid configuration in config.json. Please fix the following:",
			level: "ERROR",
		});

		for (const issue of result.error.issues) {
			const configPath =
				issue.path.length > 0
					? issue.path.map(String).join(".")
					: "config.json";
			Logger({
				message: `  ${configPath} → ${issue.message}`,
				level: "ERROR",
			});
		}

		process.exit(1);
	}
}
