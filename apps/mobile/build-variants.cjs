const roles = {
  passenger: { label: 'Passageiro', suffix: 'passageiro' },
  driver: { label: 'Motorista', suffix: 'motorista' },
};
function mobileVariant(role = 'passenger', stage = 'preview') {
  if (!roles[role]) throw new Error('EXPO_PUBLIC_APP_ROLE deve ser passenger ou driver.');
  if (!['preview', 'production'].includes(stage)) throw new Error('EXPO_PUBLIC_APP_VARIANT deve ser preview ou production.');
  const selected = roles[role];
  return {
    role,
    name: `Mobilidade ${selected.label}${stage === 'preview' ? ' Teste' : ''}`,
    applicationId: `com.mobilidade.levir.${selected.suffix}${stage === 'preview' ? '.preview' : ''}`,
    scheme: `mobilidade-${selected.suffix}${stage === 'preview' ? '-teste' : ''}`,
  };
}
module.exports = { mobileVariant };
