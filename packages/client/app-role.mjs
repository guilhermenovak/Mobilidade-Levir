export function requireAppRole(role, audience) {
  if (!['passenger', 'driver'].includes(audience)) throw new Error('A versão do aplicativo não foi configurada corretamente.');
  if (role === 'admin') throw new Error('Use o painel web para acessar a administração.');
  if (role !== audience) throw new Error(`Esta conta pertence ao aplicativo Mobilidade ${role === 'driver' ? 'Motorista' : 'Passageiro'}. Abra a versão correspondente ou use outra conta.`);
}
