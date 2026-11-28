import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import SQLite from "better-sqlite3";
import {
	ActivityType,
	type ApplicationCommandDataResolvable,
	ApplicationCommandType,
	type Client,
	Collection,
	Events,
	type Interaction,
	InteractionType,
	type PermissionResolvable,
	type PresenceStatusData,
} from "discord.js";
import { Kysely, MysqlDialect, SqliteDialect, sql } from "kysely";
import { createPool } from "mysql2";
import { configSchema } from "../schemas/config.schema.js";
import type { Database } from "../types/db.types.js";
import type {
	BotCommand,
	BotComponent,
	BotContext,
	BotEvent,
	BotInterval,
	BotModal,
} from "../types/handler.types.js";
import { consumeCooldown, missingPermissions } from "../utils/interaction.js";
import { Logger } from "../utils/logger.js";

export class Handler {
	public botClient: Client;
	private readonly intervalTimers = new Set<ReturnType<typeof setInterval>>();
	private sqliteDatabase: SQLite.Database | undefined;
	private shuttingDown = false;

	constructor(botClient: Client) {
		this.botClient = botClient;
	}

	async main(): Promise<void> {
		await this.validateConfig();
		await this.modules();
		await this.login();
		await this.registerModules();
		await this.updatePresence();
	}

	public async shutdown(): Promise<void> {
		if (this.shuttingDown) return;
		this.shuttingDown = true;
		for (const timer of this.intervalTimers) clearInterval(timer);
		this.intervalTimers.clear();
		if (this.botClient.db) await this.botClient.db.destroy();
		this.sqliteDatabase?.close();
		this.botClient.destroy();
		Logger({
			level: "SUCCESS",
			module: "handler",
			message: "Bot shutdown complete",
		});
	}

	private async database(): Promise<Kysely<Database>> {
		let dialect: MysqlDialect | SqliteDialect;

		if (this.botClient.config.database_enabled) {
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
			this.sqliteDatabase = new SQLite(
				resolve(process.cwd(), "database.sqlite"),
			);
			dialect = new SqliteDialect({
				database: this.sqliteDatabase,
			});
		}

		const db = new Kysely<Database>({
			dialect,
		});
		try {
			await sql`SELECT 1`.execute(db);
		} catch (error) {
			await db.destroy();
			throw error;
		}
		return db;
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
			Logger({
				message: `Error logging in the bot: ${message}`,
				level: "ERROR",
			});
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
		return files
			.filter(
				(file) =>
					file.endsWith(".js") ||
					file.endsWith(".ts") ||
					file.endsWith(".mjs") ||
					file.endsWith(".cjs"),
			)
			.sort((left, right) => left.localeCompare(right));
	}

	private async importModule(category: string, file: string): Promise<unknown> {
		const url = pathToFileURL(join(this.moduleDirectory(category), file)).href;
		return import(url);
	}

	private validateModule(
		category: string,
		file: string,
		module: unknown,
	): module is Record<string, unknown> {
		if (typeof module !== "object" || module === null) {
			Logger({
				level: "WARNING",
				module: "handler",
				message: `Skipped invalid ${category} module "${file}"`,
			});
			return false;
		}
		const candidate = module as Record<string, unknown>;
		const hasName =
			(typeof candidate.name === "string" && candidate.name.length > 0) ||
			((category === "components" || category === "modals") &&
				typeof candidate.customId === "string" &&
				candidate.customId.length > 0);
		if (typeof candidate.enabled !== "boolean" || !hasName) {
			Logger({
				level: "WARNING",
				module: "handler",
				message: `Skipped invalid ${category} module "${file}"`,
			});
			return false;
		}
		if (
			(candidate.cooldown !== undefined &&
				(typeof candidate.cooldown !== "number" ||
					!Number.isFinite(candidate.cooldown) ||
					candidate.cooldown < 0)) ||
			(candidate.permissions !== undefined &&
				(!Array.isArray(candidate.permissions) ||
					!candidate.permissions.every(
						(permission) =>
							typeof permission === "string" ||
							typeof permission === "number" ||
							typeof permission === "bigint",
					)))
		) {
			Logger({
				level: "WARNING",
				module: "handler",
				message: `Skipped ${category} module "${file}" because its cooldown or permissions are invalid`,
			});
			return false;
		}
		return true;
	}

	private async loadEvents() {
		const eventFiles = await this.moduleFiles("events");
		// loop through all the files in the events folder
		for (const file of eventFiles) {
			// require the event file
			const eventFile = (await this.importModule("events", file)) as {
				default: BotEvent;
			};
			const { default: event } = eventFile;
			if (
				!event ||
				!this.validateModule("events", file, event) ||
				!event.enabled
			)
				continue;
			if (this.botClient.events.has(event.name)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate event name "${event.name}" in "${file}"`,
				});
				continue;
			}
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
			const commandFile = (await this.importModule("commands", file)) as {
				default: BotCommand;
			};
			const { default: command } = commandFile;
			if (
				!command ||
				!this.validateModule("commands", file, command) ||
				!command.enabled
			)
				continue;
			if (this.botClient.commands.has(command.name)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate command name "${command.name}" in "${file}"`,
				});
				continue;
			}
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
			const contextFile = (await this.importModule("contexts", file)) as {
				default: BotContext;
			};
			const { default: context } = contextFile;
			if (
				!context ||
				!this.validateModule("contexts", file, context) ||
				!context.enabled
			)
				continue;
			if (this.botClient.contexts.has(context.name)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate context name "${context.name}" in "${file}"`,
				});
				continue;
			}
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
			const componentFile = (await this.importModule("components", file)) as {
				default: BotComponent;
			};
			const { default: component } = componentFile;
			if (
				!component ||
				!this.validateModule("components", file, component) ||
				!component.enabled
			)
				continue;
			if (this.botClient.components.has(component.customId)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate component custom ID "${component.customId}" in "${file}"`,
				});
				continue;
			}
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
			const modalFile = (await this.importModule("modals", file)) as {
				default: BotModal;
			};
			const { default: modal } = modalFile;
			if (
				!modal ||
				!this.validateModule("modals", file, modal) ||
				!modal.enabled
			)
				continue;
			if (this.botClient.modals.has(modal.customId)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate modal custom ID "${modal.customId}" in "${file}"`,
				});
				continue;
			}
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
			const intervalFile = (await this.importModule("intervals", file)) as {
				default: BotInterval;
			};
			const { default: interval } = intervalFile;
			if (
				!interval ||
				!this.validateModule("intervals", file, interval) ||
				!interval.enabled
			)
				continue;
			if (this.botClient.intervals.has(interval.name)) {
				Logger({
					level: "WARNING",
					module: "handler",
					message: `Duplicate interval name "${interval.name}" in "${file}"`,
				});
				continue;
			}

			const run = () => {
				if (this.shuttingDown || interval.running) return;
				interval.running = true;
				void Promise.resolve(interval.run(this.botClient))
					.catch((error: unknown) =>
						this.handleModuleError(`interval "${interval.name}"`, error),
					)
					.finally(() => {
						interval.running = false;
					});
			};

			if (interval.once) {
				void Promise.resolve(interval.run(this.botClient)).catch(
					(error: unknown) =>
						this.handleModuleError(`interval "${interval.name}"`, error),
				);
			} else {
				if (interval.immediate) run();
				this.intervalTimers.add(
					setInterval(run, Math.max(interval.interval, 100)),
				);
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
						({ permissions: _permissions, cooldown: _cooldown, ...cmd }) =>
							cmd as ApplicationCommandDataResolvable,
					),
					...[...contexts.values()].map(
						({ permissions: _permissions, cooldown: _cooldown, ...ctx }) =>
							ctx as ApplicationCommandDataResolvable,
					),
				];

				try {
					await readyClient.application.commands.set(
						applicationCommands,
						config.general_guild_id,
					);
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
						if (!(await this.checkAccess(interaction, command.name, command)))
							return;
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
						const command = this.botClient.commands.get(
							interaction.commandName,
						);
						if (!command) return;
						if (!command.autocomplete) return;
						if (
							!(await this.checkAccess(
								interaction,
								command.name,
								command,
								false,
							))
						) {
							await interaction.respond([]);
							return;
						}
						return await command.autocomplete(interaction);
					}
					// Handle Message Components
					case InteractionType.MessageComponent: {
						const component = [...this.botClient.components.values()]
							.sort(
								(left, right) => right.customId.length - left.customId.length,
							)
							.find(
								(candidate) =>
									interaction.customId === candidate.customId ||
									(interaction.customId.startsWith(candidate.customId) &&
										[":", "_"].includes(
											interaction.customId[candidate.customId.length] ?? "",
										)),
							);
						if (!component) return;
						if (
							!(await this.checkAccess(
								interaction,
								component.customId,
								component,
							))
						)
							return;

						let remainder = interaction.customId.slice(
							component.customId.length,
						);
						if (remainder.startsWith(":") || remainder.startsWith("_"))
							remainder = remainder.slice(1);

						const options =
							remainder.length > 0 ? remainder.split("_").filter(Boolean) : [];
						return await component.run(this.botClient, interaction, options);
					}
					// Handle Modal Submits
					case InteractionType.ModalSubmit: {
						const modal = [...this.botClient.modals.values()]
							.sort(
								(left, right) => right.customId.length - left.customId.length,
							)
							.find(
								(candidate) =>
									interaction.customId === candidate.customId ||
									(interaction.customId.startsWith(candidate.customId) &&
										[":", "_"].includes(
											interaction.customId[candidate.customId.length] ?? "",
										)),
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

	private async checkAccess(
		interaction: Interaction,
		moduleName: string,
		access: {
			permissions?: PermissionResolvable[];
			cooldown?: number;
		},
		enforceCooldown = true,
	): Promise<boolean> {
		const missing = missingPermissions(interaction, access.permissions);
		if (missing.length > 0) {
			if (interaction.isRepliable()) {
				await interaction.reply({
					content: `You do not have the required permissions: ${missing
						.map(String)
						.join(", ")}.`,
					ephemeral: true,
				});
			}
			return false;
		}

		if (enforceCooldown && access.cooldown) {
			const remainingMs = consumeCooldown(
				interaction,
				moduleName,
				access.cooldown,
			);
			if (remainingMs > 0) {
				if (interaction.isRepliable()) {
					await interaction.reply({
						content: `Please wait ${(remainingMs / 1000).toFixed(1)} seconds before using this again.`,
						ephemeral: true,
					});
				}
				return false;
			}
		}

		return true;
	}

	private async handleInteractionError(
		interaction: Interaction,
		error: unknown,
	): Promise<void> {
		this.handleModuleError("interaction", error);

		if (!interaction.isRepliable()) return;

		try {
			const content =
				"An unexpected error occurred while handling that request.";
			if (interaction.replied || interaction.deferred)
				await interaction.editReply({ content });
			else await interaction.reply({ content, ephemeral: true });
		} catch (replyError) {
			this.handleModuleError("interaction error response", replyError);
		}
	}

	public async validateConfig(): Promise<void> {
		let config: unknown;
		const configPath = resolve(process.cwd(), "config.json");
		try {
			const configJson = await readFile(configPath, "utf8");
			config = JSON.parse(configJson);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			Logger({
				message: `Unable to read config.json: ${message}`,
				level: "ERROR",
			});
			throw error;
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

		throw new Error("Invalid configuration");
	}
}
