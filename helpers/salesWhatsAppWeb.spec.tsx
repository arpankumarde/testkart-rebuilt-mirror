import { buildWaplifyChatUrl, buildWhatsAppWebUrl } from "./waplifyChatUrl";
describe("Sales contact links",()=>{
  it("normalizes local, trunk and country formats",()=>{
    for(const input of ["9876543210","09876543210","+91 98765-43210","919876543210"]){
      expect(buildWhatsAppWebUrl(input)).toBe("https://web.whatsapp.com/send?phone=919876543210");
      expect(buildWaplifyChatUrl(input)).toBe("https://app.waplify.io/chat/919876543210");
    }
  });
  it("hides WhatsApp Web for missing or invalid numbers",()=>{
    for(const input of [undefined,null,"","123","1234567890","9876543210&text=hello","+1 555 123 4567"])
      expect(buildWhatsAppWebUrl(input)).toBeNull();
  });
});