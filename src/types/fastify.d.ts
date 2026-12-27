import { AccessTokenObjType } from "@/modules/auth/auth.types.ts";
import "fastify";

declare module "fastify" {
  interface FastifyRequest {
    userObj: AccessTokenObjType;
  }
}

import type {
  FastifyReply,
  FastifyRequest,
  RouteGenericInterface,
} from "fastify";

export type Reply = FastifyReply;

export type Request<T extends RouteGenericInterface> = FastifyRequest<T>;
