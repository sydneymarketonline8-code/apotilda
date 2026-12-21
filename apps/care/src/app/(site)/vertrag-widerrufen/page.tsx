import { Withdrawal } from "@/components/Withdrawal";

export const metadata = { title: "Withdraw from contract" };

export default function WithdrawPage() {
  return (
    <div className="container-page max-w-2xl py-6">
      <h1 className="mb-2 text-2xl font-bold md:text-3xl">Withdraw from contract</h1>
      <p className="mb-4">Here you can withdraw from a contract with us – without signing in. You receive an acknowledgement by e-mail with the date and time immediately.</p>
      <Withdrawal />
    </div>
  );
}
