import { defineScreens } from "@floot/examples";
import { activeDwarf, dwarfOpened, dwarfStudent, flatGift, studentSession } from "../helpers/luckyDwarfExampleData";

export default defineScreens({
  backend: { "auth/session_GET": studentSession },
  screens: [
    { title: "Gift not opened yet", backend: { "spin-win/active_GET": activeDwarf(dwarfStudent) } },
    { title: "Gift opened", backend: { "spin-win/active_GET": activeDwarf(dwarfOpened(flatGift())) } },
  ],
});