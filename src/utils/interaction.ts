import type {
	ChatInputCommandInteraction,
	Interaction,
	PermissionResolvable,
} from "discord.js";
import { PermissionsBitField } from "discord.js";

const cooldowns = new Map<string, number>();

export function isOnCooldown(
	interaction: Interaction,
	action: string,
	durationMs: number,
): boolean {
	const key = `${action}:${interaction.user.id}`;
	const expiresAt = cooldowns.get(key) ?? 0;
	if (expiresAt > Date.now()) return true;
	cooldowns.set(key, Date.now() + durationMs);
	return false;
}

export function clearCooldown(interaction: Interaction, action: string): void {
	cooldowns.delete(`${action}:${interaction.user.id}`);
}

export function memberHasPermission(
	interaction: ChatInputCommandInteraction,
	permission: PermissionResolvable,
): boolean {
	return interaction.memberPermissions?.has(permission) ?? false;
}

export function hasAnyPermission(
	interaction: ChatInputCommandInteraction,
	permissions: PermissionResolvable[],
): boolean {
	return permissions.some((permission) =>
		interaction.memberPermissions?.has(permission),
	);
}

export function formatPermissions(permissions: PermissionResolvable[]): string {
	return permissions
		.flatMap((permission) => new PermissionsBitField(permission).toArray())
		.join(", ");
}

export async function acknowledgeIfNeeded(
	interaction: Interaction,
	ephemeral = true,
): Promise<void> {
	if (
		"deferReply" in interaction &&
		interaction.isRepliable() &&
		!interaction.replied &&
		!interaction.deferred
	) {
		await interaction.deferReply({ ephemeral });
	}
}
