with open(r'C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\jastiper-calendar\src\pages\batch-detail.tsx', 'r') as f:
    lines = f.readlines()

# Step 1: Add biayaSubTab state
for i, l in enumerate(lines):
    if 'const [activeTab, setActiveTab] = useState' in l:
        lines.insert(i + 1, '  const [biayaSubTab, setBiayaSubTab] = useState<"biaya" | "modal">("biaya");\n')
        print("Change 1: Added biayaSubTab state")
        break

# Step 2: Find the Card in biaya tab (the first Card in the biaya section)
card_line_idx = None
for i, l in enumerate(lines):
    if '<Card className="border-none shadow-soft rounded-[2.5rem] overflow-hidden"><div className="overflow-x-auto">' in l:
        if i >= 3277:  # in biaya tab
            card_line_idx = i
            break

if card_line_idx is None:
    print("ERROR: Card not found")
    exit(1)
print("Change 2: Card found at line " + str(card_line_idx + 1))

# Step 3: Find the space-y-6 </div> that closes the biaya tab content
# It comes after the Card and before )} of biaya tab
# Find the )} followed by {activeTab === "sales" (skipping blank lines)
biaya_close_line_idx = None
for i in range(card_line_idx, len(lines)):
    if lines[i].strip() == ')}':
        # Look ahead for sales marker
        for j in range(i + 1, min(i + 10, len(lines))):
            if lines[j].strip() and '{activeTab === "sales"' in lines[j].strip():
                biaya_close_line_idx = i
                break
        if biaya_close_line_idx is not None:
            break

if biaya_close_line_idx is None:
    print("ERROR: Could not find biaya tab close )}")
    exit(1)

# The </div> that closes space-y-6 is 1-2 lines before the )}
# Find the first </div> going backwards from )} line
space_div_idx = None
for j in range(biaya_close_line_idx - 1, max(biaya_close_line_idx - 5, 0), -1):
    if '</div>' in lines[j]:
        space_div_idx = j
        break

print("Change 3: space-y-6 </div> at line " + str(space_div_idx + 1))

# Step 4: Build the modified section
# The section goes from the Card to the </div> (exclusive)
# We need to:
# - Insert sub-tabs before the Card
# - Wrap the Card in {biayaSubTab === "biaya" && ( )}
# - Add modal section before </div>

indent8 = '        '
indent16 = '                '
indent18 = '                  '

subtabs = (
    indent16 + '<div className="flex items-center gap-3 mb-6">\n'
    + indent16 + '<button onClick={() => setBiayaSubTab("biaya")} className={cn("px-6 py-3 rounded-2xl font-semibold text-sm transition-all", biayaSubTab === "biaya" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>Biaya</button>\n'
    + indent16 + '<button onClick={() => setBiayaSubTab("modal")} className={cn("px-6 py-3 rounded-2xl font-semibold text-sm transition-all", biayaSubTab === "modal" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>Modal</button>\n'
    + indent16 + '</div>\n'
)

modal_section = (
    indent16 + '{biayaSubTab === "modal" && (\n'
    + indent16 + '<Card className="border-none shadow-soft rounded-[2.5rem] overflow-hidden">\n'
    + indent18 + '<div className="overflow-x-auto">\n'
    + indent18 + '<table className="w-full text-left text-sm">\n'
    + indent18 + '<thead className="bg-slate-50 border-b">\n'
    + indent18 + '<tr>\n'
    + indent18 + '<th className="px-6 py-5 uppercase font-semibold text-xs">Unit</th>\n'
    + indent18 + '<th className="px-4 py-5 uppercase font-semibold text-xs">IMEI</th>\n'
    + indent18 + '<th className="px-4 py-5 uppercase font-semibold text-xs text-right">Harga Beli</th>\n'
    + indent18 + '<th className="px-4 py-5 uppercase font-semibold text-xs text-center">Status Bayar</th>\n'
    + indent18 + '<th className="px-4 py-5 uppercase font-semibold text-xs text-right">Terbayar</th>\n'
    + indent18 + '<th className="px-4 py-5 uppercase font-semibold text-xs text-right">Sisa</th>\n'
    + indent18 + '</tr>\n'
    + indent18 + '</thead>\n'
    + indent18 + '<tbody className="divide-y divide-slate-100">\n'
    + indent18 + '{costs.filter(c => c.category === "Modal Unit (Stok)").sort((a,b) => a.id - b.id).map(c => {\n'
    + indent18 + '  const total = c.amount * c.quantity;\n'
    + indent18 + '  const paid = c.paidAmount || 0;\n'
    + indent18 + '  const remaining = total - paid;\n'
    + indent18 + '  const isLunas = remaining <= 0;\n'
    + indent18 + '  return (\n'
    + indent18 + '    <tr key={c.id} className="hover:bg-blue-50 group transition-colors">\n'
    + indent18 + '      <td className="px-6 py-5"><div className="flex flex-col gap-1"><p className="font-semibold">{c.itemName}{c.color && <span className="text-slate-500 font-normal"> - {c.color}</span>}</p>{c.imei && <p className="text-[10px] text-slate-400 font-mono">IMEI: {c.imei}</p>}</div></td>\n'
    + indent18 + '      <td className="px-4 py-5 font-mono text-xs text-slate-500">{c.imei || "-"}</td>\n'
    + indent18 + '      <td className="px-4 py-5 text-right font-semibold">{formatCurrency(total)}</td>\n'
    + indent18 + '      <td className="px-4 py-5 text-center"><span className={cn("text-[10px] font-semibold px-3 py-1 rounded-full", isLunas ? "bg-emerald-100 text-emerald-700" : remaining === total ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-700")}>{isLunas ? "LUNAS" : remaining === total ? "BELUM" : "DP"}</span></td>\n'
    + indent18 + '      <td className="px-4 py-5 text-right font-medium text-emerald-600">{formatCurrency(paid)}</td>\n'
    + indent18 + '      <td className="px-4 py-5 text-right font-medium text-red-600">{formatCurrency(remaining)}</td>\n'
    + indent18 + '    </tr>\n'
    + indent18 + '  );\n'
    + indent18 + '})}'
    + '</tbody>\n'
    + indent18 + '<tfoot className="bg-blue-50 border-t-2 border-blue-200">\n'
    + indent18 + '<tr><td colSpan={2} className="px-6 py-4 font-semibold uppercase text-base">Total Modal</td><td className="px-4 py-4 text-right font-semibold text-xl text-blue-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + (c.amount * c.quantity), 0))}</td><td className="px-4 py-4"></td><td className="px-4 py-4 text-right font-semibold text-xl text-emerald-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + (c.paidAmount || 0), 0))}</td><td className="px-4 py-4 text-right font-semibold text-xl text-red-700">{formatCurrency(costs.filter(c => c.category === "Modal Unit (Stok)").reduce((s,c) => s + ((c.amount * c.quantity) - (c.paidAmount || 0)), 0))}</td></tr>\n'
    + indent18 + '</tfoot>\n'
    + indent18 + '</table>\n'
    + indent18 + '</div>\n'
    + indent16 + '</Card>\n'
    + indent16 + ')}\n'
)

# Now assemble: from space_div_idx to the </div> is the content
# We replace it with: subtabs + {biayaSubTab==="biaya" && (Card)} + modal_section
# First find the </div> that closes the space-y-6
# It's the first </div> at or after space_div_idx

closing_div_idx = None
for j in range(space_div_idx, min(space_div_idx + 10, len(lines))):
    if lines[j].strip() == '</div>':
        closing_div_idx = j
        break

if closing_div_idx is None:
    print("ERROR: Could not find closing </div>")
    exit(1)

print("Change 3: closing </div> at line " + str(closing_div_idx + 1))

# Extract the Card lines (from card_line_idx to closing </div> exclusive)
card_lines = lines[card_line_idx:closing_div_idx]

# Build the replacement
# 1. Sub-tabs
# 2. {biayaSubTab === "biaya" && (
# 3. Card content
# 4. );}
# 5. modal_section

new_content = subtabs + '\n' + indent16 + '{biayaSubTab === "biaya" && (\n' + ''.join(card_lines) + indent16 + ')}\n' + modal_section + '\n'

# Replace lines[card_line_idx:closing_div_idx+1] with new_content
new_lines = lines[:card_line_idx] + [new_content] + lines[closing_div_idx + 1:]

with open(r'C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\jastiper-calendar\src\pages\batch-detail.tsx', 'w') as f:
    f.writelines(new_lines)

print("All changes applied!")
print("Total lines before: " + str(len(lines)) + " after: " + str(len(new_lines)))
