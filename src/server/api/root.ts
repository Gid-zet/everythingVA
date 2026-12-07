import { createCallerFactory, createTRPCRouter } from "@/server/api/trpc";
import { mailRouter } from "./routers/mail";
import { searchRouter } from "./routers/search";
import { webhooksRouter } from "./routers/webhooks";
import { calendarRouter } from "./routers/calendar";
import { accountsRouter } from "./routers/accounts";
import { organizerRouter } from "./routers/organizer";
import { procurementRouter } from "./routers/procurement";
import { tasksRouter } from "./routers/tasks";
import { leadsRouter } from "./routers/leads";
import { jobsRouter } from "./routers/jobs";
import { scholarshipsRouter } from "./routers/scholarships";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  mail: mailRouter,
  search: searchRouter,
  webhooks: webhooksRouter,
  calendar: calendarRouter,
  accounts: accountsRouter,
  organizer: organizerRouter,
  procurement: procurementRouter,
  tasks: tasksRouter,
  leads: leadsRouter,
  jobs: jobsRouter,
  scholarships: scholarshipsRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
