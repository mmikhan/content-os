import { ownWorkspaceProcedure } from "../index";
import { disconnectAccount } from "../lib/x-connect";

export const accountRouter = {
  disconnect: ownWorkspaceProcedure.handler(async ({ context }) => {
    await disconnectAccount(
      {
        app: context.xApp,
        db: context.db,
        encryptionKey: context.encryptionKey,
      },
      context.workspace.id
    );
  }),
};
