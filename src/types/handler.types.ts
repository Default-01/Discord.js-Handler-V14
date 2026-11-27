import type {
  ApplicationCommandPermissions,
  ApplicationCommandType,
  ClientEvents,
  InteractionContextType,
  MessageComponentInteraction,
  MessageContextMenuCommandInteraction,
  ModalSubmitFields,
  ModalSubmitInteraction,
  UserContextMenuCommandInteraction,
} from "discord.js";
import type {
  ApplicationCommandOptionData,
  AutocompleteInteraction,
  CacheType,
  ChatInputCommandInteraction,
  Client,
  Collection,
  CommandInteractionOptionResolver,
} from "discord.js";

declare module "discord.js" {
  export interface Client {
    commands: Collection<string, BotCommand>;
    events: Collection<string, BotEvent>;
    contexts: Collection<string, BotContext>;
    components: Collection<string, BotComponent>;
    modals: Collection<string, BotModal>;
    intervals: Collection<string, BotInterval>;
  }
}

export interface BotCommand {
  enabled: boolean;
  name: string;
  description: string;
  nsfw?: boolean;
  permissions?: ApplicationCommandPermissions[];
  contexts?: InteractionContextType[];
  options?: ApplicationCommandOptionData[];
  autocomplete?: (interaction: AutocompleteInteraction) => void;
  run: (
    client: Client,
    interaction: ChatInputCommandInteraction,
    options: Omit<
      CommandInteractionOptionResolver<CacheType>,
      "getMessage" | "getFocused"
    >,
  ) => void;
}

export interface BotEvent {
  enabled: boolean;
  name: string;
  type: keyof ClientEvents;
  once: boolean;
  // biome-ignore lint:/suspicious/noExplicitAny
  run: (...args: any) => void;
}

export interface BotContext {
  enabled: boolean;
  name: string;
  type: ApplicationCommandType;
  run: (
    client: Client,
    interaction:
      | UserContextMenuCommandInteraction
      | MessageContextMenuCommandInteraction,
  ) => void;
}

export interface BotComponent {
  enabled: boolean;
  customId: string;
  run: (
    client: Client,
    interaction: MessageComponentInteraction,
    options: string[],
  ) => void;
}

export interface BotModal {
  enabled: boolean;
  customId: string;
  run: (
    client: Client,
    interaction: ModalSubmitInteraction,
    fields: ModalSubmitFields,
  ) => void;
}

export interface BotInterval {
  enabled: boolean;
  name: string;
  interval: number;
  immediate?: boolean;
  once?: boolean;
  run: (client: Client) => void;
}
