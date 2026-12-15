import { Example, Screens } from "@floot/examples";
import { useState } from "react";
import { SpinWinCampaignDialog } from "./SpinWinCampaignDialog";

function NewCampaign() {
  const [open, setOpen] = useState(true);
  return <SpinWinCampaignDialog open={open} onOpenChange={setOpen} />;
}

export default function Showcase() {
  return (
    <>
      <h1>Campaign form</h1>
      <p>Creates a spin wheel or a lucky dwarf campaign. Choosing the game sets its slug and its starting settings.</p>
      <Screens title="Create">
        <Example title="New campaign">
          <NewCampaign />
        </Example>
      </Screens>
    </>
  );
}
