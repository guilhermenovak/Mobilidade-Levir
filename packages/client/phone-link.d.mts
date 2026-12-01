export function requestPhoneLink(
  client: {
    auth: {
      getUser(): Promise<{
        data: { user: { phone?: string } | null };
        error: Error | null;
      }>;
      updateUser(attributes: {
        phone: string;
      }): Promise<{ error: Error | null }>;
    };
  },
  phone: string,
): Promise<boolean>;
