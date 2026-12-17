import { transactionEmailItems } from "./transactionEmailItems";

describe("internal order email items", () => {
  it("represents a bundle checkout that has no individual order items", () => {
    expect(transactionEmailItems({bundleId:302,bundleTitle:"Sample bundle",bundleTeacherId:10,totalAmount:"499.00"},[]))
      .toEqual([{title:"Sample bundle",price:499,type:"bundle",teacherId:10}]);
  });
  it("uses the bundle seller rather than any component teachers", () => {
    expect(transactionEmailItems({bundleId:302,bundleTitle:"Sample bundle",bundleTeacherId:10,totalAmount:499},
      [{title:"Included course",price:200,type:"course",teacherId:20}]))
      .toEqual([{title:"Sample bundle",price:499,type:"bundle",teacherId:10}]);
  });
  it("does not change ordinary mixed-teacher product rows", () => {
    const items = [{title:"Test",price:99,type:"test",teacherId:10},{title:"Notes",price:50,type:"digital_product",teacherId:20}];
    expect(transactionEmailItems({bundleId:null,bundleTitle:null,bundleTeacherId:null,totalAmount:149},items)).toEqual(items);
  });
});