<template>
  <div class="restocking">
    <div class="page-header">
      <h2>Restocking</h2>
      <p>Set your available budget to get prioritized restocking recommendations based on demand forecasts.</p>
    </div>

    <div v-if="loading" class="loading">Loading demand data...</div>
    <div v-else-if="error" class="error">{{ error }}</div>
    <div v-else>

      <!-- Success banner -->
      <div v-if="successMessage" class="success-banner">
        {{ successMessage }}
      </div>

      <!-- Budget card -->
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Available Budget</h3>
          <span class="budget-display">${{ budget.toLocaleString() }}</span>
        </div>
        <div class="slider-wrap">
          <input
            type="range"
            v-model.number="budget"
            min="0"
            max="50000"
            step="500"
            class="budget-slider"
          />
          <div class="slider-labels">
            <span>$0</span>
            <span>$50,000</span>
          </div>
        </div>
        <div class="budget-summary" v-if="budget > 0 && enrichedItems.length > 0">
          <span class="summary-chip selected-chip">
            <strong>{{ recommendations.selected.length }}</strong> items selected
          </span>
          <span class="summary-sep">·</span>
          <span class="summary-chip">
            <strong>${{ totalSelectedCost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }}</strong> total cost
          </span>
          <span class="summary-sep">·</span>
          <span class="summary-chip remaining-chip">
            <strong>${{ remainingBudget.toLocaleString(undefined, { maximumFractionDigits: 0 }) }}</strong> remaining
          </span>
        </div>
        <div class="budget-summary" v-else-if="budget === 0">
          <span class="summary-chip muted-chip">Set a budget above to see recommendations</span>
        </div>
      </div>

      <!-- Recommended items -->
      <div class="card" v-if="recommendations.selected.length > 0">
        <div class="card-header">
          <h3 class="card-title">Recommended to Restock</h3>
          <span class="badge success">{{ recommendations.selected.length }} items</span>
        </div>
        <div class="table-container">
          <table class="restock-table">
            <thead>
              <tr>
                <th class="col-item">Item</th>
                <th class="col-sku">SKU</th>
                <th class="col-trend">Trend</th>
                <th class="col-num">Current Demand</th>
                <th class="col-num">Forecasted Qty</th>
                <th class="col-num">Unit Cost</th>
                <th class="col-num">Total Cost</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in recommendations.selected" :key="item.id">
                <td class="col-item"><strong>{{ item.item_name }}</strong></td>
                <td class="col-sku"><code class="sku-code">{{ item.item_sku }}</code></td>
                <td class="col-trend">
                  <span :class="['badge', item.trend]">{{ item.trend }}</span>
                </td>
                <td class="col-num">{{ item.current_demand.toLocaleString() }}</td>
                <td class="col-num">{{ item.restock_qty.toLocaleString() }}</td>
                <td class="col-num">${{ item.unit_cost.toFixed(2) }}</td>
                <td class="col-num"><strong>${{ item.line_cost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Empty state when budget is set but nothing fits -->
      <div class="card empty-state" v-else-if="budget > 0 && recommendations.skipped.length > 0">
        <p>No items fit within your current budget. Increase your budget or see items below.</p>
      </div>

      <!-- Over-budget items -->
      <div class="card over-budget-card" v-if="recommendations.skipped.length > 0">
        <div class="card-header">
          <h3 class="card-title over-budget-title">Over Budget</h3>
          <span class="badge danger">{{ recommendations.skipped.length }} items</span>
        </div>
        <div class="table-container">
          <table class="restock-table">
            <thead>
              <tr>
                <th class="col-item">Item</th>
                <th class="col-sku">SKU</th>
                <th class="col-trend">Trend</th>
                <th class="col-num">Current Demand</th>
                <th class="col-num">Forecasted Qty</th>
                <th class="col-num">Unit Cost</th>
                <th class="col-num">Total Cost</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in recommendations.skipped" :key="item.id" class="over-budget-row">
                <td class="col-item">{{ item.item_name }}</td>
                <td class="col-sku"><code class="sku-code">{{ item.item_sku }}</code></td>
                <td class="col-trend">
                  <span :class="['badge', item.trend]">{{ item.trend }}</span>
                </td>
                <td class="col-num">{{ item.current_demand.toLocaleString() }}</td>
                <td class="col-num">{{ item.restock_qty.toLocaleString() }}</td>
                <td class="col-num">${{ item.unit_cost.toFixed(2) }}</td>
                <td class="col-num">${{ item.line_cost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Place Order -->
      <div class="place-order-bar">
        <div class="place-order-meta" v-if="recommendations.selected.length > 0">
          {{ recommendations.selected.length }} item{{ recommendations.selected.length !== 1 ? 's' : '' }}
          &nbsp;·&nbsp;
          ${{ totalSelectedCost.toLocaleString(undefined, { maximumFractionDigits: 0 }) }} total
          &nbsp;·&nbsp;
          7-day delivery
        </div>
        <button
          class="place-order-btn"
          :disabled="recommendations.selected.length === 0"
          @click="placeOrder"
        >
          Place Restocking Order
        </button>
      </div>

    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted } from 'vue'
import { api } from '../api'
import { useRestockingOrders } from '../composables/useRestockingOrders'

// Fallback unit costs for SKUs not present in inventory data
const FALLBACK_COSTS = {
  'WDG-001': 18.00,
  'BRG-102': 12.00,
  'GSK-203': 8.00,
  'MTR-304': 89.00,
  'FLT-405': 6.00,
  'VLV-506': 32.00,
  'SNR-420': 12.00,
  'CTL-330': 28.00
}

const TREND_RANK = { increasing: 1, stable: 2, decreasing: 3 }

export default {
  name: 'Restocking',
  setup() {
    const { submitOrder } = useRestockingOrders()

    const loading = ref(true)
    const error = ref(null)
    const demandForecasts = ref([])
    const inventoryItems = ref([])
    const budget = ref(25000)
    const successMessage = ref('')

    const loadData = async () => {
      try {
        loading.value = true
        error.value = null
        ;[demandForecasts.value, inventoryItems.value] = await Promise.all([
          api.getDemandForecasts(),
          api.getInventory()
        ])
      } catch (err) {
        error.value = 'Failed to load data: ' + err.message
      } finally {
        loading.value = false
      }
    }

    // Build inventory cost map keyed by SKU
    const inventoryCostMap = computed(() => {
      const map = {}
      for (const item of inventoryItems.value) {
        map[item.sku] = item.unit_cost
      }
      return map
    })

    // Enrich demand forecasts with unit cost and restock quantity
    const enrichedItems = computed(() => {
      return demandForecasts.value.map(forecast => {
        const unit_cost = inventoryCostMap.value[forecast.item_sku]
          ?? FALLBACK_COSTS[forecast.item_sku]
          ?? 25.00
        const restock_qty = forecast.forecasted_demand
        return {
          ...forecast,
          unit_cost,
          restock_qty,
          line_cost: Math.round(restock_qty * unit_cost * 100) / 100
        }
      })
    })

    // Sort by trend priority, then by demand gap (forecasted − current) descending
    const sortedItems = computed(() => {
      return [...enrichedItems.value].sort((a, b) => {
        const trendDiff = (TREND_RANK[a.trend] ?? 99) - (TREND_RANK[b.trend] ?? 99)
        if (trendDiff !== 0) return trendDiff
        const gapA = a.forecasted_demand - a.current_demand
        const gapB = b.forecasted_demand - b.current_demand
        return gapB - gapA
      })
    })

    // Greedy budget allocation: pick items in priority order until budget is exhausted
    const recommendations = computed(() => {
      const selected = []
      const skipped = []
      let running = 0

      for (const item of sortedItems.value) {
        if (budget.value > 0 && running + item.line_cost <= budget.value) {
          selected.push(item)
          running += item.line_cost
        } else {
          skipped.push(item)
        }
      }

      return { selected, skipped }
    })

    const totalSelectedCost = computed(() =>
      recommendations.value.selected.reduce((s, i) => s + i.line_cost, 0)
    )

    const remainingBudget = computed(() => budget.value - totalSelectedCost.value)

    const placeOrder = () => {
      const order = submitOrder(recommendations.value.selected)
      const delivery = new Date(order.expected_delivery)
      const deliveryStr = delivery.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      successMessage.value = `Order ${order.order_number} placed — estimated delivery by ${deliveryStr}. View it in the Orders tab.`
      budget.value = 0
      // Clear the banner after 8 seconds
      setTimeout(() => { successMessage.value = '' }, 8000)
    }

    onMounted(loadData)

    return {
      loading,
      error,
      budget,
      enrichedItems,
      recommendations,
      totalSelectedCost,
      remainingBudget,
      successMessage,
      placeOrder
    }
  }
}
</script>

<style scoped>
/* Budget slider */
.slider-wrap {
  padding: 0.5rem 0 0.25rem;
}

.budget-slider {
  width: 100%;
  height: 6px;
  appearance: none;
  background: #e2e8f0;
  border-radius: 3px;
  outline: none;
  cursor: pointer;
}

.budget-slider::-webkit-slider-thumb {
  appearance: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #3b82f6;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(59, 130, 246, 0.4);
  transition: transform 0.15s ease;
}

.budget-slider::-webkit-slider-thumb:hover {
  transform: scale(1.15);
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: #94a3b8;
  margin-top: 0.375rem;
}

/* Budget summary chips */
.budget-summary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1rem;
  flex-wrap: wrap;
}

.summary-sep {
  color: #cbd5e1;
  font-weight: 400;
}

.summary-chip {
  font-size: 0.875rem;
  color: #475569;
}

.selected-chip strong {
  color: #059669;
}

.remaining-chip strong {
  color: #2563eb;
}

.muted-chip {
  color: #94a3b8;
  font-style: italic;
}

/* Success banner */
.success-banner {
  background: #d1fae5;
  border: 1px solid #6ee7b7;
  color: #065f46;
  padding: 0.875rem 1.25rem;
  border-radius: 8px;
  font-size: 0.938rem;
  font-weight: 500;
  margin-bottom: 1.25rem;
}

/* SKU code */
.sku-code {
  font-family: 'SF Mono', 'Fira Code', monospace;
  font-size: 0.813rem;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  padding: 1px 6px;
  color: #475569;
}

/* Table */
.restock-table {
  table-layout: fixed;
  width: 100%;
}

.col-item  { width: 240px; }
.col-sku   { width: 110px; }
.col-trend { width: 110px; }
.col-num   { width: 120px; }

/* Over-budget rows */
.over-budget-card .card-title,
.over-budget-title {
  color: #64748b;
}

.over-budget-row td {
  color: #94a3b8;
}

.over-budget-row td strong {
  color: #94a3b8;
  font-weight: 500;
}

/* Empty state */
.empty-state {
  color: #64748b;
  font-size: 0.938rem;
  text-align: center;
  padding: 2rem;
}

/* Place order bar */
.place-order-bar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1.25rem;
  padding: 1rem 0 0.5rem;
}

.place-order-meta {
  font-size: 0.875rem;
  color: #64748b;
}

.place-order-btn {
  background: #3b82f6;
  color: white;
  border: none;
  border-radius: 8px;
  padding: 0.75rem 1.75rem;
  font-size: 0.938rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.place-order-btn:hover:not(:disabled) {
  background: #2563eb;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);
}

.place-order-btn:disabled {
  background: #cbd5e1;
  color: #94a3b8;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}
</style>
