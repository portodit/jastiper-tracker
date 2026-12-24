import re

with open(r'C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\jastiper-calendar\src\pages\batch-detail.tsx', 'rb') as f:
    data = f.read()

biaya_idx = data.find(b'{activeTab === "biaya"')

# === CHANGE 1: Add biayaSubTab state ===
old_state = b'const [activeTab, setActiveTab] = useState<TabType>("timeline");'
new_state = b'''const [activeTab, setActiveTab] = useState<TabType>("timeline");
  const [biayaSubTab, setBiayaSubTab] = useState<"biaya" | "modal">("biaya");'''
data = data.replace(old_state, new_state, 1)
print("Change 1: Added biayaSubTab state")

# === CHANGE 2: Insert sub-tabs after header ===
shift = len(new_state) - len(old_state)
card_start_orig = biaya_idx + 1452
card_start = card_start_orig + shift

card_pattern = b'<Card className="border-none shadow-soft rounded-[2.5rem] overflow-hidden">'
card_at = data.find(card_pattern)
if card_at == -1:
    print("ERROR: Card pattern not found")
    exit(1)
print(f"Change 2: Card found at byte {card_at}")

subtabs_html = b'''            <div className="flex items-center gap-3">



                  <button onClick={() => setBiayaSubTab("biaya")} className={cn("px-6 py-3 rounded-2xl font-semibold text-sm transition-all", biayaSubTab === "biaya" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>Biaya</button>



                  <button onClick={() => setBiayaSubTab("modal")} className={cn("px-6 py-3 rounded-2xl font-semibold text-sm transition-all", biayaSubTab === "modal" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>Modal</button>



                </div>

                '''
data = data[:card_at] + subtabs_html + data[card_at:]
print(f"Change 2: Inserted sub-tabs before Card")

# === CHANGE 3: Wrap Card in biayaSubTab === "biaya" conditional ===
card_at_new = data.find(card_pattern)
card_close_at = data.find(b'</Card>', card_at_new)
card_content = data[card_at_new:card_close_at + 7]
wrapped = b'''                {biayaSubTab === "biaya" && (
                ''' + card_content + b'''
                )}'''
data = data[:card_at_new] + wrapped + data[card_close_at + 7:]
print(f"Change 3: Wrapped Card in conditional")

# === CHANGE 4: Add modal section ===
biaya_close_marker = b'        )}\r\n\r\n\r\n\r\n        {activeTab === "sales"'
biaya_close_at = data.find(biaya_close_marker)
if biaya_close_at == -1:
    print("ERROR: Could not find biaya close marker")
    exit(1)
print(f"Change 4: Biaya tab close found at {biaya_close_at}")

modal_section = b'''


                {biayaSubTab === "modal" && (
                <Card className="border-none shadow-soft rounded-[2.5rem] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 border-b">
                        <tr>
                          <th className="px-6 py-5 uppercase font-semibold text-xs">Unit</th>
                          <th className="px-4 py-5 uppercase font-semibold text-xs">IMEI</th>
                          <th className="px-4 py-5 uppercase font-semibold text-xs text-right">Harga Beli</th>
                          <th className="px-4 py-5 uppercase font-semibold text-xs text-center">Status Bayar</th>
                          <th className="px-4 py-5 uppercase font-semibold text-xs text-right">Terbayar</th>
                          <th className="px-4 py-5 uppercase font-semibold text-xs text-right">Sisa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {costs.filter(c => c.category === "Modal Unit (Stok)").sort((a,b) => a.id - b.id).map(c => {
                          const total = c.amount * c.quantity;
                          const paid = c.paidAmount || 0;
                          const remaining = total - paid;
                          const isLunas = remaining <= 0;
                          return (
                            <tr key={c.id} className="hover:bg-blue-50 group transition-colors">
                              <td className="px-6 py-5">
                                <div className="flex flex-col gap-1">
                                  <p className="font-semibold">{c.itemName}{c.color && <span className="text-slate-500 font-normal"> - {c.color}</span>}</p>
                                  {c.imei && <p className="text-[10px] text-slate-400 font-mono">IMEI: {c.imei}</p>}
                                </div>
                              </td>
                              <td className="px-4 py-5 font-mono text-xs text-slate-500">{c.imei || "-"}</td>
                              <td className="px-4 py-5 text-right font-semibold">{formatCurrency(total)}</td>
                              <td className="px-4 py-5 text-center">
                                <span className={cn("text-[10px] font-semibold px-3 py-1 rounded-full", isLunas ? "bg-emerald-100 text-emerald-700" : remaining === total ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700")}>
                                  {isLunas ? "LUNAS" : remaining === total ? "BELUM" : "DP"}
                                </span>
                              </td>
                              <td className="px-4 py-5 text-right font-medium text-emerald-600">{formatCurrency(paid)}</td>
                              <td className="px-4 py-5 text-right font-medium text-red-600">{formatCurrency(remaining)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-blue-50 border-t-2 border-blue-200">
                        <tr>
                          <td colSpan={2} className="px-6 py-4 font-semibold uppercase text-base">Total Modal</td>
                          <td className="px-4 py-4 text-right font-semibold text-xl text-blue-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + (c.amount * c.quantity), 0))}</td>
                          <td className="px-4 py-4 text-right font-semibold text-xl text-emerald-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + (c.paidAmount || 0), 0))}</td>
                          <td className="px-4 py-4 text-right font-semibold text-xl text-red-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + ((c.amount * c.quantity) - (c.paidAmount || 0)), 0))}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </Card>
                )}
'''
data = data[:biaya_close_at] + modal_section + data[biaya_close_at:]
print(f"Change 4: Added modal section")

with open(r'C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\jastiper-calendar\src\pages\batch-detail.tsx', 'wb') as f:
    f.write(data)

print("\nAll changes applied successfully!")
