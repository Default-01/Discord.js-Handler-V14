import type { BotModal } from "../../types/handler.types";

export default {
  enabled: true,
  customId: "example",

  run: async (_client, interaction, _fields) => {
    await interaction.reply({
      content: "Example Modal",
    });
  },
} satisfies BotModal;
