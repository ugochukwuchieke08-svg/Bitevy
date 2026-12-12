import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import OrderActions from "@/components/OrderActions";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
export default async function OrderDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .single();

  if (orderError || !order) {
    console.error("ORDER ERROR:", orderError);
    notFound();
  }

  const { data: items, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", id);

  if (itemsError) {
    console.error("ORDER ITEMS ERROR:", itemsError);
  }

  return (
    <main className="min-h-screen bg-[#fff8f0] p-5">

      <Link
        href="/restaurant/orders"
        className="inline-flex items-center gap-2 text-gray-600 hover:text-orange-600 font-semibold transition-colors mb-5"
      >
        <ArrowLeft size={20} />
        Back to Orders
      </Link>
      
      <h1 className="text-3xl font-black text-black">
        Order #{order.id}
      </h1>

      <div className="bg-white rounded-3xl shadow mt-6 p-6">
        <h2 className="text-2xl font-bold text-black">
          {order.customer_name}
        </h2>

        <p className="text-gray-500 mt-2">
          {order.phone}
        </p>

        <p className="text-gray-500">
          {order.delivery_address}
        </p>

        {order.note && (
          <div className="mt-5">
            <h3 className="font-bold text-black">
              Note
            </h3>

            <p className="text-gray-600">
              {order.note}
            </p>
          </div>
        )}
      </div>

      <div className="mt-8 bg-white rounded-3xl shadow p-6">
        <h2 className="text-2xl font-bold text-black mb-5">
          Ordered Items
        </h2>

        <div className="space-y-5">
          {items?.map((item) => (
            <div
              key={item.id}
              className="flex gap-4 items-center"
            >
              <img
                src={item.image}
                alt={item.name}
                className="w-20 h-20 rounded-2xl object-cover"
              />

              <div className="flex-1">
                <h3 className="font-bold text-black">
                  {item.name}
                </h3>

                {item.portion && (
                  <p className="mt-1 text-sm font-semibold text-orange-600">
                    {item.portion} Portion
                  </p>
                )}

                <p className="text-gray-500">
                  Qty: {item.quantity}
                </p>
              </div>

              <p className="font-black text-green-700">
                ₦{(item.price * item.quantity).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 bg-white rounded-3xl shadow p-6">
        <div className="flex justify-between">
          <span className="text-xl text-black font-bold">
            Total
          </span>

          <span className="text-3xl text-green-700 font-black">
            ₦{order.total.toLocaleString()}
          </span>
        </div>
      </div>

      <OrderActions
        orderId={order.id}
        status={order.status}
        userId={order.user_id}
      />
    </main>
  );
}