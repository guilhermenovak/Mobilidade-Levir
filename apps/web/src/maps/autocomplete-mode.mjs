export function autocompleteClass(library,keyMode){
  const Widget=keyMode==='demo'?library.BasicPlaceAutocompleteElement:library.PlaceAutocompleteElement;
  if(typeof Widget!=='function')throw new Error('A busca compatível com esta chave não está disponível no SDK. Recarregue a página ou aguarde a disponibilidade do serviço.');
  return Widget;
}
