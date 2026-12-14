import {schema} from "../endpoints/admin/finance/reconcile-invoices_POST.schema";

describe("manual invoice reconciliation requests",()=>{
  it("allows a recent scan and independent keyset cursors",()=>{
    expect(schema.safeParse({mode:"recent"}).success).toBeTrue();
    expect(schema.safeParse({mode:"recent",cursor:{ordersBefore:42,subscriptionsBefore:null}}).success).toBeTrue();
    expect(schema.safeParse({mode:"recent",cursor:{ordersBefore:null,subscriptionsBefore:12}}).success).toBeTrue();
  });
  it("allows a specific numeric order or subscription ID",()=>{
    expect(schema.safeParse({mode:"order",id:42}).success).toBeTrue();
    expect(schema.safeParse({mode:"subscription",id:42}).success).toBeTrue();
  });
  it("rejects unbounded runs and invalid IDs",()=>{
    expect(schema.safeParse({mode:"recent",limit:100000}).success).toBeFalse();
    expect(schema.safeParse({mode:"recent",cursor:{ordersBefore:-1,subscriptionsBefore:null}}).success).toBeFalse();
    for(const id of [0,-1,0.5,2147483648,"42",null]){
      expect(schema.safeParse({mode:"order",id}).success).toBeFalse();
    }
  });
});