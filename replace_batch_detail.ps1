$f = "C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\jastiper-calendar\src\pages\batch-detail.tsx"
$lines = [System.IO.File]::ReadAllLines($f)
$beforeReturn = $lines[0..1151]
$afterDialogs = $lines[1838..($lines.Length - 1)]

$newReturn = @"

  return (

  <div className="pb-20">

    {/* ===== PAGE HEADER ===== */}
    <div className="px-8 pt-8 pb-0">

      {/* Row 1: Title + Code + Status */}
      <div className="flex items-center gap-3 flex-wrap mb-4">
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 shrink-0"
          onClick={() => setLocation("/")}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>

        <h1
          className="text-3xl md:text-4xl font-black text-slate-900 uppercase tracking-tight"
          style={{ fontFamily: "Montserrat, sans-serif" }}
        >
          {batch.batchName || `Batch #${batch.id}`}
        </h1>

        <span
          className={cn(
            "px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider",
            batch.status === "selesai"
              ? "bg-emerald-100 text-emerald-700"
              : batch.status === "tutup"
              ? "bg-red-100 text-red-700"
              : "bg-blue-100 text-blue-700"
          )}
          style={{ fontFamily: "Montserrat, sans-serif" }}
        >
          {batch.status === "deal" ? "BERLANGSUNG" : batch.status.toUpperCase()}
        </span>

        {batch.batchCode && (
          <span
            className="px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600"
            style={{ fontFamily: "Montserrat, sans-serif" }}
          >
            {batch.batchCode}
          </span>
        )}
      </div>

      {/* Row 2: Action Buttons */}
      <div className="flex items-center gap-2 flex-wrap pb-4">
        <button
          onClick={generatePDF}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-all"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          <Download className="w-4 h-4" />
          Unduh PDF
        </button>

        <div className={cn("flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-base border", sales.length === currentUnitCount && currentUnitCount > 0 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200")}>
          <span className="text-xs opacity-60 uppercase" style={{ fontFamily: "Montserrat, sans-serif" }}>Terjual</span>
          <span style={{ fontFamily: "Poppins, sans-serif" }}>{sales.length} / {currentUnitCount} PCS</span>
        </div>

        {batch.status !== "selesai" && batch.status !== "tutup" && (
          <button
            onClick={() => setIsFinishBatchOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            <CheckCircle className="w-4 h-4" />
            Selesai
          </button>
        )}

        <button
          onClick={() => setIsEditBatchOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-all"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          <Edit className="w-4 h-4" />
          Edit
        </button>

        <button
          onClick={() => setIsDeleteBatchOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-sm font-medium hover:bg-red-100 transition-all"
          style={{ fontFamily: "Poppins, sans-serif" }}
        >
          <Trash2 className="w-4 h-4" />
          Hapus
        </button>
      </div>
    </div>

    {/* ===== MAIN CONTENT ===== */}
    <div className="px-8 pt-6">

      {/* Closed Batch Banner */}
      {batch.status === "tutup" && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-red-500 text-white flex items-center justify-center shrink-0">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-red-800 text-base" style={{ fontFamily: "Montserrat, sans-serif" }}>Batch Ditutup</p>
            <p className="text-sm text-red-600 mt-0.5" style={{ fontFamily: "Poppins, sans-serif" }}>Alasan: {batch.closeReason}</p>
          </div>
        </div>
      )}

      {/* ===== ROW 1: INFORMASI UMUM ===== */}
      <Card className="mb-5 border-slate-200 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <h2 className="text-xs font-bold text-blue-600 uppercase tracking-widest" style={{ fontFamily: "Montserrat, sans-serif" }}>Informasi Umum</h2>
        </div>
        <CardContent className="p-0">
          <div className="grid grid-cols-3 divide-x divide-slate-100">

            {/* Jastiper */}
            <div className="p-6">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3" style={{ fontFamily: "Montserrat, sans-serif" }}>Jastiper</p>
              <p className="text-xl font-bold text-slate-900 leading-snug" style={{ fontFamily: "Poppins, sans-serif" }}>{profile?.name}</p>
              {profile?.jastiperCode && (
                <p className="text-xs text-slate-400 font-semibold mt-1" style={{ fontFamily: "Montserrat, sans-serif" }}>{profile.jastiperCode}</p>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                {profile?.whatsapp && (
                  <a href={profile.whatsapp.startsWith("http") ? profile.whatsapp : `https://wa.me/${profile.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-xs font-semibold hover:bg-green-100 transition-colors">
                    WA
                  </a>
                )}
                {profile?.instagram && (
                  <a href={profile.instagram.startsWith("http") ? profile.instagram : `https://instagram.com/${profile.instagram.replace("@", "")}`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pink-50 text-pink-700 text-xs font-semibold hover:bg-pink-100 transition-colors">
                    IG
                  </a>
                )}
              </div>
            </div>

            {/* Periode */}
            <div className="p-6">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3" style={{ fontFamily: "Montserrat, sans-serif" }}>Periode Batch</p>
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Berangkat</p>
                  <p className="text-base font-bold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.departureDate), "dd MMMM yyyy")}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Pulang</p>
                  <p className="text-base font-bold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.returnDate), "dd MMMM yyyy")}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Durasi</p>
                  <p className="text-base font-bold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{batch.totalDays || differenceInDays(new Date(batch.returnDate), new Date(batch.departureDate))} Hari</p>
                </div>
              </div>
            </div>

            {/* Tujuan & Metode */}
            <div className="p-6">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3" style={{ fontFamily: "Montserrat, sans-serif" }}>Tujuan &amp; Metode</p>
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-slate-400 mb-0.5">Negara Tujuan</p>
                  <p className="text-base font-bold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{batch.country || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-1.5">Metode</p>
                  <span className="inline-block px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>
                    {batch.procurementMethod || "-"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== ROW 2: KAPASITAS & RINGKASAN KEUANGAN ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 mb-6">

        {/* Kapasitas & Unit */}
        <Card className="lg:col-span-2 border-slate-200 shadow-sm">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <h2 className="text-xs font-bold text-blue-600 uppercase tracking-widest" style={{ fontFamily: "Montserrat, sans-serif" }}>Kapasitas &amp; Unit</h2>
          </div>
          <CardContent className="p-6">
            <div className="grid grid-cols-3 divide-x divide-slate-100 text-center mb-4">
              <div>
                <p className="text-5xl font-black text-slate-800 leading-none" style={{ fontFamily: "Montserrat, sans-serif" }}>{batch.totalUnit}</p>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide mt-2" style={{ fontFamily: "Montserrat, sans-serif" }}>Kapasitas</p>
              </div>
              <div>
                <p className="text-5xl font-black text-blue-600 leading-none" style={{ fontFamily: "Montserrat, sans-serif" }}>{currentUnitCount}</p>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide mt-2" style={{ fontFamily: "Montserrat, sans-serif" }}>Aktual</p>
              </div>
              <div>
                <p className="text-5xl font-black leading-none" style={{ fontFamily: "Montserrat, sans-serif", color: (batch.totalUnit - currentUnitCount) > 0 ? "#059669" : "#ea580c" }}>{batch.totalUnit - currentUnitCount}</p>
                <p className="text-xs text-slate-400 font-semibold uppercase tracking-wide mt-2" style={{ fontFamily: "Montserrat, sans-serif" }}>Sisa</p>
              </div>
            </div>
            {batch.totalUnit > 0 && (
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn("h-full rounded-full transition-all", currentUnitCount >= batch.totalUnit ? "bg-amber-500" : "bg-blue-500")}
                  style={{ width: `${Math.min(100, (currentUnitCount / batch.totalUnit) * 100)}%` }}
                />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Ringkasan Keuangan */}
        <Card className="lg:col-span-3 border-slate-200 shadow-sm">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <h2 className="text-xs font-bold text-blue-600 uppercase tracking-widest" style={{ fontFamily: "Montserrat, sans-serif" }}>Ringkasan Keuangan</h2>
          </div>
          <CardContent className="p-0">
            <div className="grid grid-cols-5 divide-x divide-slate-100">
              <div className="p-5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1" style={{ fontFamily: "Montserrat, sans-serif" }}>Total Modal</p>
                <p className="text-lg font-extrabold text-slate-800 leading-tight" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(costs.reduce((s, c) => s + c.amount * c.quantity, 0))}</p>
              </div>
              <div className="p-5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1" style={{ fontFamily: "Montserrat, sans-serif" }}>Sisa / DP</p>
                <p className="text-lg font-extrabold text-amber-600 leading-tight" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(summary?.totalKekurangan || 0)}</p>
              </div>
              <div className="p-5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1" style={{ fontFamily: "Montserrat, sans-serif" }}>Sudah Lunas</p>
                <p className="text-lg font-extrabold text-emerald-600 leading-tight" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(summary?.totalModalLunas || 0)}</p>
              </div>
              <div className="p-5">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1" style={{ fontFamily: "Montserrat, sans-serif" }}>Omzet</p>
                <p className="text-lg font-extrabold text-blue-600 leading-tight" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(summary?.totalOmzet || 0)}</p>
              </div>
              <div className={cn("p-5", (summary?.totalProfit || 0) < 0 ? "bg-red-50" : "bg-emerald-50")}>
                <div className="flex items-center gap-1 mb-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ fontFamily: "Montserrat, sans-serif", color: (summary?.totalProfit || 0) < 0 ? "#dc2626" : "#059669" }}>Net Profit</p>
                  {(summary?.totalProfit || 0) < 0 && <AlertTriangle className="w-3.5 h-3.5 text-red-500" />}
                </div>
                <p className="text-xl font-black leading-tight" style={{ fontFamily: "Poppins, sans-serif", color: (summary?.totalProfit || 0) < 0 ? "#dc2626" : "#059669" }}>
                  {formatCurrency(summary?.totalProfit || 0)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ===== TABS ===== */}
      <div className="mb-5">
        <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-xl w-fit">
          <button
            onClick={() => setActiveTab("timeline")}
            className={cn(
              "flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all",
              activeTab === "timeline"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-100"
            )}
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            <History className="w-4 h-4" />
            Timeline
          </button>
          <button
            onClick={() => setActiveTab("biaya")}
            className={cn(
              "flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all",
              activeTab === "biaya"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-100"
            )}
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            <DollarSign className="w-4 h-4" />
            Biaya
          </button>
          <button
            onClick={() => setActiveTab("sales")}
            className={cn(
              "flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold transition-all",
              activeTab === "sales"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-100"
            )}
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            <ShoppingCart className="w-4 h-4" />
            Sales
          </button>
        </div>
      </div>

      {/* ===== TAB CONTENT ===== */}

      {/* TIMELINE */}
      {activeTab === "timeline" && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "Montserrat, sans-serif" }}>Timeline Aktivitas</h3>
            <button
              onClick={() => setIsAddActivityOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              <Plus className="w-4 h-4" />
              Tambah Aktivitas
            </button>
          </div>

          {/* Visual Timeline */}
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-8">
              <div className="relative flex items-center justify-center gap-4 md:gap-6 overflow-x-auto pb-2">
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <button onClick={() => toggleEventStatus("departure")}
                    className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", isDepartureDone ? "bg-blue-600 text-white shadow-md" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>
                    <Plane className="w-8 h-8" />
                  </button>
                  <div className="text-center">
                    <p className="font-bold text-xs uppercase text-slate-700" style={{ fontFamily: "Montserrat, sans-serif" }}>Berangkat</p>
                    <p className="text-xs text-slate-400 mt-0.5" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.departureDate), "dd MMM")}</p>
                  </div>
                </div>

                {sortedEvents.length > 0 && (
                  <div className="h-1 bg-slate-200 rounded-full w-8 shrink-0" />
                )}

                {sortedEvents.map((ev) => (
                  <div key={ev.originalIndex} className="flex items-center shrink-0">
                    <div className="flex flex-col items-center gap-2">
                      <button onClick={() => toggleEventStatus(ev.originalIndex)}
                        className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", ev.isCompleted ? "bg-blue-600 text-white shadow-md" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>
                        {ev.isCompleted ? <CheckSquare className="w-8 h-8" /> : <Square className="w-8 h-8" />}
                      </button>
                      <div className="text-center max-w-[80px]">
                        <p className="font-bold text-xs uppercase text-slate-700 leading-tight" style={{ fontFamily: "Montserrat, sans-serif" }}>{ev.type}</p>
                        <p className="text-xs text-slate-400 mt-0.5" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(ev.date), "dd MMM")}</p>
                      </div>
                    </div>
                    <div className="h-1 bg-slate-200 rounded-full w-6 shrink-0 mx-1" />
                  </div>
                ))}

                <div className="flex flex-col items-center gap-2 shrink-0">
                  <button onClick={() => toggleEventStatus("return")}
                    className={cn("w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200", isReturnDone ? "bg-blue-600 text-white shadow-md" : "bg-slate-100 text-slate-500 hover:bg-slate-200")}>
                    <Home className="w-8 h-8" />
                  </button>
                  <div className="text-center">
                    <p className="font-bold text-xs uppercase text-slate-700" style={{ fontFamily: "Montserrat, sans-serif" }}>Pulang</p>
                    <p className="text-xs text-slate-400 mt-0.5" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.returnDate), "dd MMM")}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Empty State */}
          {sortedEvents.length === 0 && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-10 text-center">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-4">
                  <History className="w-7 h-7 text-slate-400" />
                </div>
                <p className="text-base font-semibold text-slate-500" style={{ fontFamily: "Poppins, sans-serif" }}>Belum ada aktivitas tambahan</p>
              </CardContent>
            </Card>
          )}

          {/* Activity List */}
          <Card className="border-slate-200 shadow-sm">
            <div className="px-6 py-4 border-b border-slate-100">
              <h4 className="text-sm font-bold text-slate-600 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Daftar Aktivitas</h4>
            </div>
            <div className="overflow-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3.5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Status</th>
                    <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Aktivitas</th>
                    <th className="px-4 py-3.5 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Tanggal</th>
                    <th className="px-6 py-3.5 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className={cn("transition-colors", isDepartureDone && "bg-blue-50/30")}>
                    <td className="px-6 py-4">
                      <button onClick={() => toggleEventStatus("departure")}>
                        {isDepartureDone ? <CheckSquare className="w-5 h-5 text-blue-600" /> : <Square className="w-5 h-5 text-slate-300" />}
                      </button>
                    </td>
                    <td className="px-4 py-4">
                      <span className="font-semibold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>Berangkat</span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-slate-500" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.departureDate), "dd MMMM yyyy")}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-xs text-slate-400 italic">Wajib</span>
                    </td>
                  </tr>
                  {sortedEvents.map((ev) => (
                    <tr key={ev.originalIndex} className={cn("transition-colors", ev.isCompleted && "bg-blue-50/30")}>
                      <td className="px-6 py-4">
                        <button onClick={() => toggleEventStatus(ev.originalIndex)}>
                          {ev.isCompleted ? <CheckSquare className="w-5 h-5 text-blue-600" /> : <Square className="w-5 h-5 text-slate-300" />}
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-semibold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{ev.type}</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-sm text-slate-500" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(ev.date), "dd MMMM yyyy")}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => toggleEventStatus(ev.originalIndex)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:bg-blue-50 transition-colors" style={{ fontFamily: "Poppins, sans-serif" }}>
                            {ev.isCompleted ? "Batalkan" : "Selesai"}
                          </button>
                          <button onClick={() => { const originalEvent = (batch.optionalEvents || [])[ev.originalIndex]; const isPredefined = ACTIVITY_TYPES.some((t) => t.id === originalEvent.type); setNewActivityType(isPredefined ? originalEvent.type : "Lainnya"); if (!isPredefined) setCustomActivityType(originalEvent.type); setNewActivityDate(originalEvent.date); setIsEditingActivity(true); setEditingActivityIdx(ev.originalIndex); setIsAddActivityOpen(true); }}
                            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-blue-600 transition-colors">
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => { const events = [...(batch.optionalEvents || [])]; events.splice(ev.originalIndex, 1); handleUpdateBatchField("optionalEvents", events); }}
                            className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  <tr className={cn("transition-colors", isReturnDone && "bg-blue-50/30")}>
                    <td className="px-6 py-4">
                      <button onClick={() => toggleEventStatus("return")}>
                        {isReturnDone ? <CheckSquare className="w-5 h-5 text-blue-600" /> : <Square className="w-5 h-5 text-slate-300" />}
                      </button>
                    </td>
                    <td className="px-4 py-4">
                      <span className="font-semibold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>Pulang</span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-slate-500" style={{ fontFamily: "Poppins, sans-serif" }}>{format(new Date(batch.returnDate), "dd MMMM yyyy")}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="text-xs text-slate-400 italic">Wajib</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* BIAYA */}
      {activeTab === "biaya" && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "Montserrat, sans-serif" }}>Anggaran</h3>
            <div className="flex items-center gap-2">
              {isOverLimit && (
                <button onClick={handleTrimUnits}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-sm font-semibold hover:bg-red-100 transition-all animate-pulse"
                  style={{ fontFamily: "Poppins, sans-serif" }}>
                  <Trash2 className="w-4 h-4" />
                  Rapikan Unit
                </button>
              )}
              <button onClick={() => setIsAddActivityCostOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all"
                style={{ fontFamily: "Poppins, sans-serif" }}>
                <Plus className="w-4 h-4" />
                Tambah
              </button>
            </div>
          </div>

          {costs.length === 0 && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-12 text-center">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-4">
                  <DollarSign className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-lg font-bold text-slate-500 mb-2" style={{ fontFamily: "Montserrat, sans-serif" }}>Belum Ada Anggaran</h3>
                <p className="text-sm text-slate-400" style={{ fontFamily: "Poppins, sans-serif" }}>Tambahkan biaya pengadaan unit dan operasional</p>
              </CardContent>
            </Card>
          )}

          {costs.length > 0 && (
            <Card className="border-slate-200 shadow-sm">
              <div className="overflow-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-5 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Nama Item</th>
                      <th className="px-3 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Kategori</th>
                      <th className="px-3 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Harga</th>
                      <th className="px-3 py-4 text-center text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Qty</th>
                      <th className="px-3 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Total</th>
                      <th className="px-3 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Terbayar</th>
                      <th className="px-3 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Sisa</th>
                      <th className="px-3 py-4 text-center text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Status</th>
                      <th className="px-3 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {costs.map((c) => {
                      const total = c.amount * c.quantity;
                      const paid = c.paidAmount || 0;
                      const remaining = total - paid;
                      const isLunas = remaining <= 0;
                      const isUnpaid = remaining === total;
                      let statusClass = "bg-slate-100 text-slate-600";
                      let statusText = "DP";
                      if (isLunas) { statusClass = "bg-emerald-100 text-emerald-700"; statusText = "LUNAS"; }
                      else if (isUnpaid) { statusClass = "bg-red-100 text-red-700"; statusText = "BELUM"; }
                      return (
                        <tr key={c.id} className="hover:bg-blue-50/20 transition-colors group">
                          <td className="px-5 py-4">
                            <p className="font-semibold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>
                              {c.itemName}{c.category === "Modal Unit (Stok)" && c.color && !c.itemName.toLowerCase().includes(c.color.toLowerCase()) ? ` ${c.color}` : ""}
                            </p>
                            {c.imei && <p className="text-xs text-slate-400 font-mono mt-0.5">{c.imei}</p>}
                          </td>
                          <td className="px-3 py-4">
                            <span className="text-[11px] font-semibold uppercase bg-slate-100 px-2.5 py-1.5 rounded-lg text-slate-600" style={{ fontFamily: "Poppins, sans-serif" }}>{c.category}</span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <span className="font-semibold text-slate-700" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(c.amount)}</span>
                          </td>
                          <td className="px-3 py-4 text-center">
                            <span className="font-semibold text-slate-700" style={{ fontFamily: "Poppins, sans-serif" }}>{c.quantity}</span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <span className="font-bold text-blue-600" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(total)}</span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <span className="font-semibold text-emerald-600" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(paid)}</span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <span className="font-semibold text-red-600" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(remaining)}</span>
                          </td>
                          <td className="px-3 py-4 text-center">
                            <span className={cn("text-[11px] font-bold px-3 py-1.5 rounded-full uppercase", statusClass)} style={{ fontFamily: "Poppins, sans-serif" }}>{statusText}</span>
                          </td>
                          <td className="px-3 py-4 text-right">
                            <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {!isLunas && (
                                <button onClick={() => updateCost.mutate({ id: c.id, data: { paidAmount: total, isPaid: true } })} className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors" title="Jadikan Lunas">
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                              )}
                              <button onClick={() => { setEditingCostId(c.id); setCostForm({ category: c.category, itemName: c.itemName, iphoneId: "", iphoneColor: c.color || "", amount: String(c.amount), quantity: String(c.quantity), paymentStatus: c.paidAmount >= c.amount * c.quantity ? "lunas" : "dp", paidAmount: String(c.paidAmount), imei: c.imei || "", isFree: c.amount === 0 }); setIsEditCostOpen(true); }}
                                className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors">
                                <Edit className="w-4 h-4" />
                              </button>
                              <button onClick={() => deleteCost.mutate(c.id)} className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-blue-50 border-t-2 border-blue-200">
                    <tr>
                      <td colSpan={4} className="px-5 py-4">
                        <span className="text-sm font-bold text-slate-800" style={{ fontFamily: "Montserrat, sans-serif" }}>Total Biaya</span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <span className="text-lg font-bold text-blue-700" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(costs.reduce((s, c) => s + c.amount * c.quantity, 0))}</span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <span className="text-lg font-bold text-emerald-700" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(costs.reduce((s, c) => s + (c.paidAmount || 0), 0))}</span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <span className="text-lg font-bold text-red-700" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(costs.reduce((s, c) => s + ((c.amount * c.quantity) - (c.paidAmount || 0)), 0))}</span>
                      </td>
                      <td colSpan={2}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* SALES */}
      {activeTab === "sales" && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: "Montserrat, sans-serif" }}>Sales</h3>
            <button onClick={() => setIsAddingSale(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-all"
              style={{ fontFamily: "Poppins, sans-serif" }}>
              <Plus className="w-4 h-4" />
              Catat Sales
            </button>
          </div>

          {sales.length === 0 && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-12 text-center">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center mb-4">
                  <ShoppingCart className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-lg font-bold text-slate-500 mb-2" style={{ fontFamily: "Montserrat, sans-serif" }}>Belum Ada Penjualan</h3>
                <p className="text-sm text-slate-400" style={{ fontFamily: "Poppins, sans-serif" }}>Catat penjualan untuk setiap unit</p>
              </CardContent>
            </Card>
          )}

          {sales.length > 0 && (
            <Card className="border-slate-200 shadow-sm">
              <div className="overflow-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="px-6 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Unit</th>
                      <th className="px-4 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Pembeli</th>
                      <th className="px-4 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Harga Jual</th>
                      <th className="px-4 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Pembayaran</th>
                      <th className="px-4 py-4 text-center text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Status</th>
                      <th className="px-4 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Tanggal</th>
                      <th className="px-4 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Profit</th>
                      <th className="px-6 py-4 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider" style={{ fontFamily: "Montserrat, sans-serif" }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sales.map((sale, idx) => {
                      const unitCost = costs.find((c) => c.id === sale.unitId)?.amount || 0;
                      const profit = sale.sellingPrice - unitCost;
                      const paid = sale.paidAmount || 0;
                      const remaining = sale.sellingPrice - paid;
                      let statusClass = "bg-amber-100 text-amber-700";
                      let statusText = "DP";
                      if (remaining <= 0) { statusClass = "bg-emerald-100 text-emerald-700"; statusText = "LUNAS"; }
                      else if (remaining === sale.sellingPrice) { statusClass = "bg-red-100 text-red-700"; statusText = "BELUM"; }
                      return (
                        <tr key={idx} className="hover:bg-blue-50/20 transition-colors group">
                          <td className="px-6 py-4">
                            <p className="font-semibold text-slate-800" style={{ fontFamily: "Poppins, sans-serif" }}>{sale.unit?.itemName || sale.itemName || "Unit"}</p>
                            <p className="text-xs text-slate-400 uppercase mt-0.5" style={{ fontFamily: "Poppins, sans-serif" }}>IMEI: {sale.unit?.imei || "-"}</p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-semibold text-slate-700" style={{ fontFamily: "Poppins, sans-serif" }}>{sale.seller?.name || "-"}</span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-bold text-blue-600" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(sale.sellingPrice)}</span>
                          </td>
                          <td className="px-4 py-4">
                            <p className="text-xs text-emerald-600 font-semibold" style={{ fontFamily: "Poppins, sans-serif" }}>P: {formatCurrency(paid)}</p>
                            <p className="text-xs text-red-600 font-semibold" style={{ fontFamily: "Poppins, sans-serif" }}>S: {formatCurrency(remaining)}</p>
                          </td>
                          <td className="px-4 py-4 text-center">
                            <span className={cn("text-[11px] font-bold px-3 py-1.5 rounded-full uppercase", statusClass)} style={{ fontFamily: "Poppins, sans-serif" }}>{statusText}</span>
                          </td>
                          <td className="px-4 py-4">
                            <span className="text-sm text-slate-500" style={{ fontFamily: "Poppins, sans-serif" }}>{sale.saleDate ? format(new Date(sale.saleDate), "dd MMM yyyy") : "-"}</span>
                          </td>
                          <td className="px-4 py-4 text-right">
                            <span className="font-bold" style={{ fontFamily: "Poppins, sans-serif", color: profit >= 0 ? "#059669" : "#dc2626" }}>{formatCurrency(profit)}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => { setEditingSaleId(sale.id); setSaleForm({ sellerId: String(sale.sellerId), costItemId: String(sale.unitId), sellingPrice: String(sale.sellingPrice), paymentStatus: (sale.paymentStatus as any) || (sale.paidAmount >= sale.sellingPrice ? "lunas" : "dp"), paidAmount: String(sale.paidAmount), saleDate: sale.saleDate || new Date().toISOString().split("T")[0] }); setIsEditSaleOpen(true); }}
                                className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors">
                                <Edit className="w-4 h-4" />
                              </button>
                              <button onClick={() => deleteSale.mutate(sale.id)} className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200">
                    <tr>
                      <td colSpan={2} className="px-6 py-4">
                        <span className="text-sm font-bold text-slate-800" style={{ fontFamily: "Montserrat, sans-serif" }}>Total Penjualan</span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-2xl font-black text-blue-600" style={{ fontFamily: "Poppins, sans-serif" }}>{formatCurrency(sales.reduce((s, sale) => s + sale.sellingPrice, 0))}</span>
                      </td>
                      <td colSpan={4}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>

    {/* ===== DIALOGS ===== */}
"@

$newLines = @()
$newLines += $beforeReturn
$newLines += $newReturn.Split("`n")
$newLines += $afterDialogs

[System.IO.File]::WriteAllLines($f, $newLines)
Write-Host "Done. Total lines: $($newLines.Length)"
