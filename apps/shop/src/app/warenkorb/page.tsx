import type { Metadata } from "next";
import Link from "@pharmacy/ui/ZoneLink";
import { formatPrice, formatUnitPrice } from "@pharmacy/core";
import { Icon } from "@pharmacy/ui/Icon";
import { CartLineControls, CouponForm } from "@/components/cart-client";
import { PackIllustration } from "@/components/product-bits";
import { productHref } from "@/server/catalog";
import { getCartData, resolveCart, type CartLineView } from "@/server/cart";

export const metadata: Metadata = { title: "Basket", robots: { index: false, follow: false } };

function Lines({ lines }: { lines: CartLineView[] }) {
  return (
    <ul className="divide-y divide-line">
      {lines.map((l) => (
        <li key={l.product.id} className="flex gap-3 py-4">
          <div className="w-20 shrink-0">
            <PackIllustration p={l.product} size={80} />
          </div>
          <div className="flex-1">
            <Link href={productHref(l.product)} className="font-bold hover:underline">
              {l.product.name}, {l.product.packLabel}
            </Link>
            <p className="text-sm text-ink-muted">
              {formatPrice(l.product.priceCents)} je Packung · {formatUnitPrice(l.product.priceCents, l.product.packAmount, l.product.packUnit)}
            </p>
            <CartLineControls id={l.product.id} quantity={l.quantity} max={l.product.maxOrderQuantity} name={l.product.name} />
          </div>
          <div className="text-right">
            {l.discountCents > 0 && <p className="text-sm text-ink-muted line-through">{formatPrice(l.grossCents)}</p>}
            <p className="font-bold">{formatPrice(l.netCents)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function CartPage() {
  const cart = await resolveCart(await getCartData());
  const progress = cart.freeShipping.thresholdCents ? Math.min(100, Math.round((cart.totalCents / cart.freeShipping.thresholdCents) * 100)) : 100;

  return (
    <div className="container-page py-6">
      <h1 className="mb-4 text-2xl font-bold md:text-3xl">Basket</h1>
      {cart.lines.length === 0 ? (
        <div className="card p-6">
          <p className="mb-3">Your basket is empty.</p>
          <Link href="/" className="btn btn-primary">
            Continue shopping
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            {cart.groups.shop.length > 0 && (
              <section aria-labelledby="g-shop" className="card p-4">
                <h2 id="g-shop" className="text-lg font-bold">
                  Standard items
                </h2>
                <Lines lines={cart.groups.shop} />
              </section>
            )}
            {cart.groups.cold.length > 0 && (
              <section aria-labelledby="g-cold" className="card p-4">
                <h2 id="g-cold" className="flex items-center gap-2 text-lg font-bold">
                  <Icon name="snow" /> Chilled items
                </h2>
                <p className="hint">Sent by refrigerated delivery only: not to a parcel locker and not before a weekend or public holiday.</p>
                <Lines lines={cart.groups.cold} />
              </section>
            )}
          </div>
          <aside aria-label="Summary" className="card h-fit space-y-3 p-4">
            {cart.freeShipping.missingCents > 0 ? (
              <div>
                <p>{formatPrice(cart.freeShipping.missingCents)} more for free delivery.</p>
                <div role="progressbar" aria-label="Progress towards free delivery" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="mt-1 h-2 rounded bg-canvas">
                  <div className="h-2 rounded bg-primary-700" style={{ width: `${progress}%` }} />
                </div>
              </div>
            ) : (
              <p className="text-ok">Your order qualifies for free delivery.</p>
            )}
            <CouponForm current={cart.coupon?.code ?? null} />
            {cart.messages.map((m) => (
              <p key={m} className="text-sm text-warn">
                {m}
              </p>
            ))}
            <dl className="grid grid-cols-[1fr_auto] gap-y-1">
              <dt>Subtotal</dt>
              <dd className="text-right">{formatPrice(cart.subtotalCents)}</dd>
              {cart.couponDiscountCents > 0 && (
                <>
                  <dt>Voucher {cart.coupon?.code}</dt>
                  <dd className="text-right">−{formatPrice(cart.couponDiscountCents)}</dd>
                </>
              )}
              <dt>Delivery from</dt>
              <dd className="text-right">{formatPrice(cart.shippingFromCents)}</dd>
              <dt className="font-bold">Total</dt>
              <dd className="text-right font-bold">{formatPrice(cart.totalCents + cart.shippingFromCents)}</dd>
            </dl>
            <p className="hint">Incl. VAT. You choose the delivery method at checkout.</p>
            <Link href="/kasse" className="btn btn-cta w-full">
              Go to checkout
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
