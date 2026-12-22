import { defineStore } from 'pinia';

export function describeError(error: unknown) {
  const { error: details } = error as { error?: { error?: string } };
  if (details?.error) return details.error;
  console.error(error);
  return 'The device is not reachable.';
}

export const useStatusStore = defineStore('Status', {
  state: () => ({
    error: null as string | null,
  }),
  actions: {
    // Shows the error if the action fails and returns whether it succeeded.
    async run(action: () => Promise<unknown>) {
      this.error = null;
      try {
        await action();
        return true;
      } catch (error) {
        this.error = describeError(error);
        return false;
      }
    },
  },
});
