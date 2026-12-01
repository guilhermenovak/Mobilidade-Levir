export async function requestPhoneLink(client, phone) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user)
    throw new Error("Entre novamente para verificar seu telefone.");
  if (data.user.phone) {
    if (`+${data.user.phone.replace(/^\+/, "")}` === phone) return false;
    throw new Error(
      "Esta conta já tem um telefone de acesso verificado. A troca de número requer um fluxo próprio de confirmação.",
    );
  }
  const result = await client.auth.updateUser({ phone });
  if (result.error) throw result.error;
  return true;
}
