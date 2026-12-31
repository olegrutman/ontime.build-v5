import { z } from "zod/v4";

export const Reminders = z.object({
  reminders: z.array(z.object({ id: z.uuid(), title: z.string(), dueAt: z.iso.datetime({ offset: true }), project: z.string().nullable() })),
  /** Active projects a reminder can be tied to. */
  projects: z.array(z.object({ id: z.uuid(), name: z.string() })),
  /** False for a person with no company, who has nowhere to keep reminders. */
  canAdd: z.boolean(),
});

export const CreateReminderInput = z.object({ title: z.string().trim().min(1).max(200), dueAt: z.iso.datetime({ offset: true }), projectId: z.uuid().nullable() });
export const ReminderCompletedInput = z.object({ id: z.uuid(), completed: z.boolean() });
