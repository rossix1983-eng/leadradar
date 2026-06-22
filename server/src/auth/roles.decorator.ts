import { SetMetadata } from "@nestjs/common";
import type { Tier } from "./roles";

export const ROLES_KEY = "roles";
export const Roles = (...tiers: Tier[]) => SetMetadata(ROLES_KEY, tiers);
