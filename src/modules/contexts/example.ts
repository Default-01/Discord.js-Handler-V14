import { ApplicationCommandType } from "discord.js";
import type { BotContext } from "../../types/handler.types";

export default {
  enabled: true,
  name: "example",
  type: ApplicationCommandType.User,

  run: async (_client, interaction) => {
    await interaction.reply({
      ephemeral: true,
      content: "Example Context Menu",
    });
  },
} satisfies BotContext;
