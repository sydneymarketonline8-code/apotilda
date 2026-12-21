import type { Metadata } from "next";
import { Checkout } from "@/components/Checkout";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <div className="container-page py-6">
      <h1 className="mb-4 text-2xl font-bold">Checkout</h1>
      <Checkout />
    </div>
  );
}
