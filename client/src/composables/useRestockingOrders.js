import { ref } from 'vue'

// Module-level singleton — shared across Restocking and Orders views
const submittedOrders = ref([])

export function useRestockingOrders() {
  const submitOrder = (selectedItems) => {
    const now = new Date()
    const delivery = new Date(now)
    delivery.setDate(delivery.getDate() + 7)

    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '')
    const seq = String(submittedOrders.value.length + 1).padStart(4, '0')

    const order = {
      id: crypto.randomUUID(),
      order_number: `RST-${dateStr}-${seq}`,
      submitted_at: now.toISOString(),
      expected_delivery: delivery.toISOString(),
      items: selectedItems.map(item => ({
        sku: item.item_sku,
        name: item.item_name,
        quantity: item.restock_qty,
        unit_cost: item.unit_cost,
        line_total: item.line_cost
      })),
      total_value: Math.round(selectedItems.reduce((s, i) => s + i.line_cost, 0) * 100) / 100,
      status: 'Processing'
    }

    submittedOrders.value.push(order)
    return order
  }

  return { submittedOrders, submitOrder }
}
