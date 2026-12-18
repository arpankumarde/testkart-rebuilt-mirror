/** Removes the testkart.in payment link that used to be saved at the top of a paid event's description. */
export function stripEventBanner(html:string){return html.replace(/^<p data-event-checkout="1">.*?<\/p>/,"")}
export function eventPrice(paid:boolean,text:string){
 if(!paid)return 0;
 if(!/^\d{1,5}(\.\d{1,2})?$/.test(text.trim())||Number(text)<1||Number(text)>99999)return null;
 return Number(text);
}