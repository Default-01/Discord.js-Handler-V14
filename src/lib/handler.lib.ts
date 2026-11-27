import { readFile, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import SQLite from "better-sqlite3";
import {
	ActivityType,
	type ApplicationCommandDataResolvable,
	ApplicationCommandType,
	type Client,
	Collection,
	Events,
	InteractionType,
	type Interaction,
	type PresenceStatusData,
} from "discord.js";
import { Kysely, MysqlDialect, SqliteDialect } from "kysely";
import { createPool } from "mysql2";
import { type BotConfigType, configSchema } from "../schemas/config.schema.js";
import type { Database } from "../types/db.types.js";
import type {
	BotCommand,
	BotComponent,
	BotContext,
	BotEvent,
	BotInterval,
	BotModal,
} from "../types/handler.types.js";
import { Logger } from "../utils/logger.js";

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
			await this.botClient.login(this.botClient.config.general_bot_token);
			Logger({
				message: `Bot logged in successfully as ${this.botClient.user?.username}!`,
				level: "SUCCESS",
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			Logger({ message: `Error logging in the bot: ${message}`, level: "ERROR" });
			throw error;
		}
	}

	private async modules() {
		// Initialize the bot client with configuration and collections
		this.botClient.commands = new Collection();
		this.botClient.events = new Collection();
		this.botClient.contexts = new Collection();
		this.botClient.components = new Collection();
		this.botClient.modals = new Collection();
		this.botClient.intervals = new Collection();
		this.botClient.db = await this.database();
		this.botClient.cache = new Collection();

		// Load bot modules
		await Promise.all([
			this.loadEvents(),
			this.loadCommands(),
			this.loadContexts(),
			this.loadComponents(),
			this.loadModals(),
			this.loadIntervals(),
		]);
	}

	private moduleDirectory(category: string): string {
		return join(
			dirname(fileURLToPath(import.meta.url)),
			"..",
			"modules",
			category,
		);
	}

	private async moduleFiles(category: string): Promise<string[]> {
		const files = await readdir(this.moduleDirectory(category));
		return files.filter(
			(file) =>
				file.endsWith(".js") ||
				file.endsWith(".ts") ||
				file.endsWith(".mjs") ||
				file.endsWith(".cjs"),
		);
	}

	private async importModule(category: string, file: string): Promise<unknown> {
		const url = pathToFileURL(
			join(this.moduleDirectory(category), file),
		).href;
		return import(url);
	}

	private async loadEvents() {
		const eventFiles = await this.moduleFiles("events");
		// loop through all the files in the events folder
		for (const file of eventFiles) {
			// require the event file
			const eventFile = (await this.importModule(
				"events",
				file,
			)) as { default: BotEvent };
			const { default: event } = eventFile;
			if (!event?.enabled) continue;
			// if the event is enabled, add it to the client
			const listener = (...args: unknown[]) =>
				Promise.resolve(event.run(...args)).catch((error: unknown) =>
					this.handleModuleError(`event "${event.name}"`, error),
				);
			if (event.once) this.botClient.once(event.type, listener);
			else this.botClient.on(event.type, listener);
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
		const commandFiles = await this.moduleFiles("commands");
		// loop through all the files in the commands folder
		for (const file of commandFiles) {
			// require the command file
			const commandFile = (await this.importModule(
				"commands",
				file,
			)) as { default: BotCommand };
			const { default: command } = commandFile;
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
		const contextFiles = await this.moduleFiles("contexts");
		// loop through all the files in the contexts folder
		for (const file of contextFiles) {
			// require the context file
			const contextFile = (await this.importModule(
				"contexts",
				file,
			)) as { default: BotContext };
			const { default: context } = contextFile;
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
		const componentFiles = await this.moduleFiles("components");
		// loop through all the files in the components folder
		for (const file of componentFiles) {
			// require the component file
			const componentFile = (await this.importModule(
				"components",
				file,
			)) as { default: BotComponent };
			const { default: component } = componentFile;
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
		const modalFiles = await this.moduleFiles("modals");
		// loop through all the files in the modals folder
		for (const file of modalFiles) {
			// require the modal file
			const modalFile = (await this.importModule(
				"modals",
				file,
			)) as { default: BotModal };
			const { default: modal } = modalFile;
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
		const intervalFiles = await this.moduleFiles("intervals");
		// loop through all the files in the intervals folder
		for (const file of intervalFiles) {
			// require the interval file
			const intervalFile = (await this.importModule(
				"intervals",
				file,
			)) as { default: BotInterval };
			const { default: interval } = intervalFile;
			if (!interval?.enabled) continue;

			const run = () =>
				Promise.resolve(interval.run(this.botClient)).catch((error: unknown) =>
					this.handleModuleError(`interval "${interval.name}"`, error),
				);

			if (interval.once) {
				await run();
			} else {
				if (interval.immediate) await run();
				setInterval(() => {
					void run();
				}, interval.interval);
			}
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
			try {
				switch (interaction.type) {
					// Handle Application Commands
					case InteractionType.ApplicationCommand: {
						const command =
							this.botClient.commands.get(interaction.commandName) ||
							this.botClient.contexts.get(interaction.commandName);
						if (!command) return;
						if (interaction.commandType === ApplicationCommandType.ChatInput)
							return await (command as BotCommand).run(
								this.botClient,
								interaction,
								interaction.options,
							);
						if (
							interaction.commandType === ApplicationCommandType.User ||
							interaction.commandType === ApplicationCommandType.Message
						)
							return await (command as BotContext).run(
								this.botClient,
								interaction,
							);
						return;
					}
					// Handle Application Command Autocomplete
					case InteractionType.ApplicationCommandAutocomplete: {
						const command =
							this.botClient.commands.get(interaction.commandName);
						if (!command) return;
						return await command.autocomplete(interaction);
					}
					// Handle Message Components
					case InteractionType.MessageComponent: {
						const component = this.botClient.components.find((candidate) =>
							interaction.customId.startsWith(candidate.customId),
						);
						if (!component) return;

						let remainder = interaction.customId.slice(
							component.customId.length,
						);
						if (remainder.startsWith(":") || remainder.startsWith("_"))
							remainder = remainder.slice(1);

						const options =
							remainder.length > 0 ? remainder.split("_").filter(Boolean) : [];
						return await component.run(
							this.botClient,
							interaction,
							options,
						);
					}
					// Handle Modal Submits
					case InteractionType.ModalSubmit: {
						const modal = this.botClient.modals.find((candidate) =>
							interaction.customId.startsWith(candidate.customId),
						);
						if (!modal) return;
						return await modal.run(
							this.botClient,
							interaction,
							interaction.fields,
						);
					}
					default:
						break;
				}
			} catch (error) {
				await this.handleInteractionError(interaction, error);
			}
		});
	}

	private handleModuleError(moduleName: string, error: unknown): void {
		const message = error instanceof Error ? error.message : String(error);
		Logger({
			level: "ERROR",
			module: "handler",
			message: `${moduleName} failed: ${message}`,
		});
	}

	private async handleInteractionError(
		interaction: Interaction,
		error: unknown,
	): Promise<void> {
		this.handleModuleError("interaction", error);

		if (!interaction.isRepliable()) return;

		try {
			const content = "An unexpected error occurred while handling that request.";
			if (interaction.replied || interaction.deferred)
				await interaction.editReply({ content });
			else await interaction.reply({ content, ephemeral: true });
		} catch (replyError) {
			this.handleModuleError("interaction error response", replyError);
		}
	}

	public async validateConfig(): Promise<void> {
		let config: unknown;
		try {
			const configJson = await readFile(
				join(process.cwd(), "config.json"),
				"utf8",
			);
			config = JSON.parse(configJson);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			Logger({
				message: `Unable to read config.json: ${message}`,
				level: "ERROR",
			});
			process.exit(1);
			return;
		}

		const result = configSchema.safeParse(config);
		if (result.success) {
			this.botClient.config = result.data;
			return;
		}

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
