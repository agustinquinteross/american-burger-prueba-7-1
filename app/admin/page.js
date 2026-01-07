'use client'
import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'

// --- IMPORTS DE LOS MODALES ---
import AdminProductForm from '../../components/AdminProductForm'
import AdminGroupForm from '../../components/AdminGroupForm'
import AdminCouponForm from '../../components/AdminCouponForm' 
import AdminBannerForm from '../../components/AdminBannerForm'

import { Loader2, Power, LogOut, RefreshCw, ShoppingBag, Utensils, Plus, Trash2, Layers, Ticket, MapPin, Edit, X, Calendar, Hash, Megaphone, Image as ImageIcon } from 'lucide-react'

export default function AdminPage() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('orders') 
  
  // LOGIN
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // DATOS
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [categories, setCategories] = useState([])
  const [modifierGroups, setModifierGroups] = useState([])
  const [coupons, setCoupons] = useState([])
  const [banners, setBanners] = useState([])

  // ESTADOS PARA MODALES
  const [showProductModal, setShowProductModal] = useState(false)
  const [productToEdit, setProductToEdit] = useState(null)
  
  const [showGroupModal, setShowGroupModal] = useState(false)
  const [groupToEdit, setGroupToEdit] = useState(null)

  const [showCouponModal, setShowCouponModal] = useState(false)
  const [couponToEdit, setCouponToEdit] = useState(null)

  const [showBannerModal, setShowBannerModal] = useState(false)

  // EXTRAS (PESTAÑA EXTRAS)
  const [selectedGroupId, setSelectedGroupId] = useState(null) 
  const [groupOptions, setGroupOptions] = useState([])

  // --- INICIO Y REALTIME ---
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session) loadAllData()
      else setLoading(false)
    })

    // Escuchar nuevos pedidos en tiempo real
    const channel = supabase
      .channel('realtime-orders') 
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, 
        (payload) => {
          alert('🔔 ¡NUEVO PEDIDO! ' + payload.new.customer_name)
          fetchOrders()
        }
      )
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  // --- CARGA DE DATOS ---
  const loadAllData = async () => {
    setLoading(true)
    try {
        await Promise.all([
            fetchCategories(),
            fetchModifiers(),
            fetchProducts(),
            fetchOrders(),
            fetchCoupons(),
            fetchBanners()
        ])
    } catch (error) { console.error("Error cargando datos:", error) }
    setLoading(false)
  }

  const fetchProducts = async () => {
    const { data } = await supabase.from('products').select('*, categories(name)').order('id')
    setProducts(data || [])
  }

  const fetchOrders = async () => {
    const { data } = await supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false })
    setOrders(data || [])
  }

  const fetchCategories = async () => {
    const { data } = await supabase.from('categories').select('*').order('id')
    setCategories(data || [])
  }

  const fetchModifiers = async () => {
    const { data } = await supabase.from('modifier_groups').select('*').order('id')
    setModifierGroups(data || [])
  }

  const fetchCoupons = async () => {
    const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false }) 
    
    if (error) {
        // Fallback si created_at no existe aún
        const { data: retry } = await supabase.from('coupons').select('*')
        setCoupons(retry || [])
    } else {
        setCoupons(data || [])
    }
  }

  const fetchBanners = async () => {
    const { data } = await supabase.from('banners').select('*').order('id', { ascending: false })
    setBanners(data || [])
  }

  const fetchGroupOptions = async (groupId) => {
    const { data } = await supabase.from('modifier_options').select('*').eq('group_id', groupId).order('id')
    setGroupOptions(data || [])
    setSelectedGroupId(groupId)
  }

  // --- ACTIONS: LOGIN ---
  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) alert("Error: " + error.message)
    else loadAllData()
    setLoading(false)
  }

  // --- ACTIONS: PRODUCTOS ---
  const handleCreateProduct = () => { setProductToEdit(null); setShowProductModal(true) }
  const handleEditProduct = (p) => { setProductToEdit(p); setShowProductModal(true) }
  
  const deleteProduct = async (id) => {
    if (!confirm('¿Eliminar producto?')) return
    await supabase.from('product_modifiers').delete().eq('product_id', id)
    await supabase.from('products').delete().eq('id', id)
    fetchProducts()
  }
  
  const toggleActive = async (id, current) => {
    await supabase.from('products').update({ is_active: !current }).eq('id', id)
    fetchProducts()
  }

  // --- ACTIONS: GRUPOS ---
  const handleCreateGroup = () => { setGroupToEdit(null); setShowGroupModal(true) }
  const handleEditGroup = (g) => { setGroupToEdit(g); setShowGroupModal(true) }
  
  const deleteGroup = async (id, e) => {
      e.stopPropagation()
      if(!confirm('¿Borrar este grupo y sus opciones?')) return
      await supabase.from('modifier_options').delete().eq('group_id', id)
      await supabase.from('modifier_groups').delete().eq('id', id)
      fetchModifiers()
      if(selectedGroupId === id) { setSelectedGroupId(null); setGroupOptions([]) }
  }

  // --- ACTIONS: OPCIONES (INGREDIENTES) ---
  const addOption = async () => {
      if(!selectedGroupId) return
      const { error } = await supabase.from('modifier_options').insert([{ group_id: selectedGroupId, name: 'Nueva Opción', price: 0, is_available: true }])
      if(!error) fetchGroupOptions(selectedGroupId)
  }

  const updateOption = async (id, field, value) => {
      setGroupOptions(prev => prev.map(opt => opt.id === id ? { ...opt, [field]: value } : opt))
      const { error } = await supabase.from('modifier_options').update({ [field]: value }).eq('id', id)
      if(error) fetchGroupOptions(selectedGroupId) 
  }

  const deleteOption = async (id) => {
      if(!confirm('¿Borrar opción?')) return
      await supabase.from('modifier_options').delete().eq('id', id)
      fetchGroupOptions(selectedGroupId)
  }

  // --- ACTIONS: CUPONES ---
  const handleCreateCoupon = () => { setCouponToEdit(null); setShowCouponModal(true) }
  const handleEditCoupon = (c) => { setCouponToEdit(c); setShowCouponModal(true) }
  
  const deleteCoupon = async (code) => {
      if(!confirm('¿Eliminar cupón permanentemente?')) return
      await supabase.from('coupons').delete().eq('code', code)
      fetchCoupons()
  }

  // --- ACTIONS: BANNERS ---
  const deleteBanner = async (id) => {
    if(!confirm('¿Eliminar banner?')) return
    await supabase.from('banners').delete().eq('id', id)
    fetchBanners()
  }
  const toggleBannerActive = async (id, current) => {
    await supabase.from('banners').update({ is_active: !current }).eq('id', id)
    fetchBanners()
  }

  // -- RENDER --
  if (!session) return <LoginScreen email={email} setEmail={setEmail} password={password} setPassword={setPassword} handleLogin={handleLogin} loading={loading} />

  return (
    <div className="min-h-screen bg-black font-sans text-gray-200 pb-24">
      {/* NAVBAR */}
      <nav className="bg-gray-900 border-b border-gray-800 p-4 sticky top-0 z-40 flex justify-between items-center backdrop-blur-md bg-opacity-80">
        <div className="flex items-center gap-2">
            <span className="font-black text-xl italic text-red-600 tracking-tighter">AMERICAN <span className="text-yellow-500">ADMIN</span></span> 
        </div>
        <div className="flex gap-4">
          <button onClick={loadAllData} className="p-2 hover:bg-gray-800 rounded-full text-gray-400 hover:text-white transition"><RefreshCw size={18}/></button>
          <button onClick={() => supabase.auth.signOut()} className="flex items-center gap-2 text-xs bg-red-900/50 text-red-200 px-3 py-1 rounded hover:bg-red-600 hover:text-white transition border border-red-900"><LogOut size={14} /> Salir</button>
        </div>
      </nav>

      {/* TABS CON SCROLL HORIZONTAL (CORREGIDO) */}
      <div className="flex justify-start md:justify-center bg-gray-900/50 border-b border-gray-800 overflow-x-auto sticky top-[73px] z-30 backdrop-blur-md custom-scrollbar hide-scrollbar">
        <div className="flex items-center px-4 md:px-0 min-w-full md:min-w-0">
            {[
                { id: 'orders', icon: ShoppingBag, label: 'PEDIDOS' },
                { id: 'menu', icon: Utensils, label: 'MENÚ' },
                { id: 'extras', icon: Layers, label: 'EXTRAS' },
                { id: 'coupons', icon: Ticket, label: 'CUPONES' },
                { id: 'promos', icon: Megaphone, label: 'PROMOS' }
            ].map(tab => (
                <button 
                    key={tab.id} 
                    onClick={() => setActiveTab(tab.id)} 
                    className={`
                        flex items-center gap-2 px-6 py-4 font-black text-sm tracking-wider transition-all whitespace-nowrap border-b-2 shrink-0
                        ${activeTab === tab.id 
                            ? 'border-red-600 text-white bg-gray-800' 
                            : 'border-transparent text-gray-500 hover:text-gray-300'}
                    `}
                >
                    <tab.icon size={16}/> {tab.label}
                </button>
            ))}
        </div>
      </div>

      <main className="max-w-6xl mx-auto p-4 sm:p-6">
        
        {/* === PEDIDOS === */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
             {orders.length === 0 && <div className="text-center text-gray-600 mt-20 text-lg font-bold">Esperando pedidos... 🕒</div>}
             {orders.map(o => (
                <div key={o.id} className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden shadow-lg animate-in fade-in slide-in-from-bottom-2">
                    <div className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center bg-gray-800/50 border-b border-gray-800 gap-4">
                        <div>
                            <div className="flex items-center gap-3 mb-1">
                                <span className="font-black text-lg text-white">#{o.id}</span>
                                <span className="text-xs text-gray-400 bg-black px-2 py-1 rounded">{new Date(o.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                            </div>
                            <h3 className="font-bold text-gray-200">{o.customer_name} <span className="text-gray-500 text-sm font-normal">({o.customer_phone})</span></h3>
                            {o.customer_address && <p className="text-xs text-red-400 flex items-center gap-1 mt-1"><MapPin size={12}/> {o.customer_address}</p>}
                        </div>
                        <select 
                            value={o.status} 
                            onChange={(e) => { supabase.from('orders').update({ status: e.target.value }).eq('id', o.id).then(fetchOrders) }}
                            className={`bg-black border border-gray-700 text-sm font-bold rounded-lg p-2 outline-none focus:border-red-500 ${o.status === 'pending' ? 'text-yellow-500' : o.status === 'cooking' ? 'text-red-500' : o.status === 'delivery' ? 'text-blue-400' : 'text-green-500'}`}
                        >
                            <option value="pending">⏳ Pendiente</option>
                            <option value="cooking">🔥 Cocinando</option>
                            <option value="delivery">🛵 Enviado</option>
                            <option value="completed">✅ Entregado</option>
                        </select>
                    </div>
                    <div className="p-4">
                        {o.order_items.map(i => (
                            <div key={i.id} className="flex gap-3 py-3 border-b border-gray-800 last:border-0 text-sm items-start">
                                <span className="font-bold text-red-500 mt-0.5">{i.quantity}x</span>
                                <div>
                                    <span className="text-gray-200 font-bold block">{i.product_name}</span>
                                    {i.options && i.options.length > 0 && (
                                        <div className="text-xs text-yellow-500 font-medium bg-yellow-900/10 inline-block px-1.5 py-0.5 rounded mt-1 border border-yellow-900/30">
                                            + {i.options}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        <div className="mt-3 pt-3 flex justify-between items-center font-black text-xl text-white">
                            <span>TOTAL</span>
                            <span className="text-yellow-500">${o.total}</span>
                        </div>
                    </div>
                </div>
             ))}
          </div>
        )}

        {/* === MENÚ === */}
        {activeTab === 'menu' && (
           <div className="space-y-6">
             <div className="flex justify-end">
                <button onClick={handleCreateProduct} className="bg-red-600 hover:bg-red-700 text-white px-5 py-2 rounded-lg font-bold flex items-center gap-2 shadow-lg shadow-red-900/20 transition">
                    <Plus size={18}/> NUEVO PRODUCTO
                </button>
             </div>
             
             <div className="grid gap-4">
                {products.map(p => (
                    <div key={p.id} className={`bg-gray-900 border border-gray-800 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center ${!p.is_active ? 'opacity-50 grayscale' : ''}`}>
                        <div className="w-16 h-16 bg-black rounded-lg overflow-hidden shrink-0 border border-gray-800">
                            {p.image_url ? <img src={p.image_url} className="w-full h-full object-cover"/> : <div className="flex items-center justify-center h-full text-xl">🍔</div>}
                        </div>
                        
                        <div className="flex-1 w-full">
                             <div className="flex justify-between items-center">
                                 <div>
                                     <h3 className="font-bold text-white text-lg">{p.name}</h3>
                                     <p className="text-xs text-gray-500">{p.categories?.name} • ${p.price}</p>
                                 </div>
                                 <div className="flex gap-2">
                                     <button onClick={() => toggleActive(p.id, p.is_active)} className={`p-2 rounded-lg border ${p.is_active ? 'border-green-900 bg-green-900/20 text-green-500' : 'border-gray-700 bg-gray-800 text-gray-500'}`}><Power size={18} /></button>
                                     <button onClick={() => handleEditProduct(p)} className="bg-blue-900/30 text-blue-400 hover:bg-blue-900/50 hover:text-white px-4 py-2 rounded-lg font-bold text-sm border border-blue-900/50 transition">Editar</button>
                                     <button onClick={() => deleteProduct(p.id)} className="bg-red-900/20 text-red-500 hover:bg-red-900/40 p-2 rounded-lg border border-red-900/30"><Trash2 size={18}/></button>
                                 </div>
                             </div>
                        </div>
                    </div>
                ))}
             </div>
           </div>
        )}

        {/* === EXTRAS === */}
        {activeTab === 'extras' && (
            <div className="grid md:grid-cols-2 gap-6 h-[calc(100vh-200px)]">
                {/* COLUMNA GRUPOS */}
                <div className="bg-gray-900 rounded-xl border border-gray-800 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-800/50">
                        <h3 className="font-bold text-white flex items-center gap-2"><Layers size={18}/> GRUPOS</h3>
                        <button onClick={handleCreateGroup} className="text-xs bg-red-600 text-white px-3 py-2 rounded font-bold flex gap-1 hover:bg-red-500 transition"><Plus size={14}/> NUEVO</button>
                    </div>
                    <div className="p-4 overflow-y-auto flex-1 space-y-2 custom-scrollbar">
                        {modifierGroups.map(g => (
                            <div key={g.id} onClick={() => fetchGroupOptions(g.id)} className={`p-4 rounded-xl border cursor-pointer flex justify-between items-center transition group ${selectedGroupId === g.id ? 'bg-red-900/20 border-red-600 ring-1 ring-red-600' : 'bg-black border-gray-800 hover:border-gray-600'}`}>
                                <div>
                                    <span className={`font-bold text-sm block ${selectedGroupId === g.id ? 'text-white' : 'text-gray-300'}`}>{g.name}</span>
                                    <div className="flex gap-2 mt-1">
                                        <span className="text-[10px] bg-gray-800 px-2 py-0.5 rounded text-gray-400 border border-gray-700">
                                            {g.min_selection === 1 && g.max_selection === 1 ? 'Radio (1)' : `Multi (Máx ${g.max_selection})`}
                                        </span>
                                        {g.min_selection > 0 && <span className="text-[10px] bg-red-900/30 text-red-400 px-2 py-0.5 rounded font-bold">Obligatorio</span>}
                                    </div>
                                </div>
                                <div className="flex gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={(e) => { e.stopPropagation(); handleEditGroup(g) }} className="p-2 text-blue-400 hover:bg-blue-900/30 rounded"><Edit size={14}/></button>
                                    <button onClick={(e) => deleteGroup(g.id, e)} className="p-2 text-red-500 hover:bg-red-900/30 rounded"><Trash2 size={14}/></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                
                {/* COLUMNA OPCIONES */}
                <div className="bg-gray-900 rounded-xl border border-gray-800 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-800 flex justify-between items-center bg-gray-800/50">
                        <h3 className="font-bold text-white flex items-center gap-2"><Utensils size={18}/> OPCIONES</h3>
                        {selectedGroupId && (
                           <button onClick={addOption} className="text-xs bg-green-600 text-white px-3 py-2 rounded font-bold flex gap-1 hover:bg-green-500 transition"><Plus size={14}/> AGREGAR</button>
                        )}
                    </div>
                    <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
                        {!selectedGroupId ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-600 space-y-2">
                                <Layers size={40} className="opacity-20"/>
                                <p className="text-sm">Selecciona un grupo para ver opciones</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                 {groupOptions.map(opt => (
                                     <div key={opt.id} className="flex gap-3 items-center bg-black p-3 rounded-xl border border-gray-800 hover:border-gray-600 transition group">
                                         <div className="flex-1">
                                            <input 
                                                className="bg-transparent text-white text-sm font-medium w-full outline-none placeholder-gray-600 focus:text-red-500 transition-colors" 
                                                defaultValue={opt.name} 
                                                placeholder="Nombre Opción"
                                                onBlur={(e) => updateOption(opt.id, 'name', e.target.value)} 
                                            />
                                         </div>
                                         <div className="flex items-center bg-gray-900 rounded-lg px-3 py-1.5 border border-gray-700 focus-within:border-yellow-500">
                                            <span className="text-xs text-gray-500 mr-1">$</span>
                                            <input 
                                                className="bg-transparent text-yellow-500 text-sm font-bold w-14 text-right outline-none" 
                                                type="number" 
                                                defaultValue={opt.price} 
                                                onBlur={(e) => updateOption(opt.id, 'price', e.target.value)} 
                                            />
                                         </div>
                                         <button 
                                            onClick={() => updateOption(opt.id, 'is_available', !opt.is_available)}
                                            className={`px-2 py-1.5 rounded text-[10px] font-bold uppercase w-20 text-center border transition-all ${opt.is_available ? 'border-green-600 text-green-500 bg-green-900/20 hover:bg-green-900/30' : 'border-red-800 text-red-500 bg-red-900/20 hover:bg-red-900/30 line-through decoration-red-500'}`}
                                         >
                                            {opt.is_available ? 'EN STOCK' : 'AGOTADO'}
                                         </button>
                                         <button onClick={() => deleteOption(opt.id)} className="text-gray-600 hover:text-red-500 p-1.5 hover:bg-red-900/20 rounded transition"><Trash2 size={16}/></button>
                                     </div>
                                 ))}
                                 {groupOptions.length === 0 && <p className="text-xs text-gray-500 text-center py-10 border border-dashed border-gray-800 rounded-xl">Vacío. Agrega opciones arriba.</p>}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

        {/* === CUPONES === */}
        {activeTab === 'coupons' && (
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                 <div className="flex justify-end mb-4">
                    <button onClick={handleCreateCoupon} className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-xs font-bold flex gap-2 transition shadow-lg shadow-red-900/20">
                        <Plus size={14}/> NUEVO CUPÓN
                    </button>
                 </div>
                 
                 <div className="grid gap-3">
                     {coupons.map(c => {
                         const isExpired = c.expires_at && new Date(c.expires_at) < new Date()
                         const isSoldOut = c.usage_limit && c.times_used >= c.usage_limit
                         const isActive = !isExpired && !isSoldOut
                         const statusColor = isActive ? 'text-green-500' : 'text-red-500'

                         return (
                             <div key={c.code} className={`flex flex-col sm:flex-row justify-between items-start sm:items-center bg-black border ${isActive ? 'border-gray-800' : 'border-red-900/30 bg-red-900/5'} p-4 rounded-xl transition`}>
                                 <div>
                                     <div className="flex items-center gap-3">
                                         <span className={`font-black tracking-widest text-lg ${statusColor}`}>{c.code}</span>
                                         {!isActive && (
                                             <span className="text-[10px] bg-red-900/30 text-red-500 px-2 py-0.5 rounded border border-red-900/50 font-bold">
                                                 {isExpired ? 'VENCIDO' : 'AGOTADO'}
                                             </span>
                                         )}
                                     </div>
                                     <div className="text-xs text-gray-500 mt-2 flex flex-wrap gap-4 font-medium">
                                         <span className="flex items-center gap-1"><Ticket size={12}/> {c.discount_type === 'percent' ? `${c.value}% OFF` : `$${c.value} OFF`}</span>
                                         {c.usage_limit && <span className="flex items-center gap-1"><Hash size={12}/> {c.times_used} / {c.usage_limit} Usos</span>}
                                         {c.expires_at && <span className="flex items-center gap-1"><Calendar size={12}/> Vence: {new Date(c.expires_at).toLocaleDateString()}</span>}
                                     </div>
                                 </div>
                                 <div className="flex gap-2 mt-4 sm:mt-0">
                                     <button onClick={() => handleEditCoupon(c)} className="p-2 text-blue-500 hover:bg-blue-900/20 rounded border border-transparent hover:border-blue-900/30 transition"><Edit size={16}/></button>
                                     <button onClick={() => deleteCoupon(c.code)} className="p-2 text-red-500 hover:bg-red-900/20 rounded border border-transparent hover:border-red-900/30 transition"><Trash2 size={16}/></button>
                                 </div>
                             </div>
                         )
                     })}
                     {coupons.length === 0 && <p className="text-center text-gray-600 py-10">No hay cupones activos.</p>}
                 </div>
            </div>
        )}

        {/* === PROMOS (BANNERS) === */}
        {activeTab === 'promos' && (
            <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
                 <div className="flex justify-end mb-4">
                    <button onClick={() => setShowBannerModal(true)} className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded text-xs font-bold flex gap-2 shadow-lg shadow-red-900/20">
                        <Plus size={14}/> SUBIR BANNER
                    </button>
                 </div>
                 
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     {banners.map(b => (
                         <div key={b.id} className={`group relative bg-black border rounded-xl overflow-hidden transition ${b.is_active ? 'border-gray-800' : 'border-red-900/50 opacity-70 grayscale'}`}>
                             {/* Imagen */}
                             <div className="aspect-video w-full relative">
                                 <img src={b.image_url} alt="Banner" className="w-full h-full object-cover" />
                                 <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300 gap-4">
                                     <button onClick={() => deleteBanner(b.id)} className="bg-red-600 text-white p-3 rounded-full hover:scale-110 transition"><Trash2 size={20}/></button>
                                 </div>
                             </div>
                             
                             {/* Footer Info */}
                             <div className="p-3 flex justify-between items-center border-t border-gray-800">
                                 <span className="font-bold text-sm text-gray-300 truncate pr-4">{b.title || 'Sin Título'}</span>
                                 <button onClick={() => toggleBannerActive(b.id, b.is_active)} className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${b.is_active ? 'border-green-800 bg-green-900/20 text-green-500' : 'border-gray-700 bg-gray-800 text-gray-500'}`}>
                                     {b.is_active ? 'VISIBLE' : 'OCULTO'}
                                 </button>
                             </div>
                         </div>
                     ))}
                     {banners.length === 0 && <p className="col-span-2 text-center text-gray-600 py-10">No hay promos activas. ¡Sube una!</p>}
                 </div>
            </div>
        )}

      </main>

      {/* --- MODALES --- */}
      {showProductModal && (
        <AdminProductForm 
            productToEdit={productToEdit} 
            onCancel={() => setShowProductModal(false)} 
            onSaved={() => { setShowProductModal(false); fetchProducts() }} 
        />
      )}

      {showGroupModal && (
        <AdminGroupForm 
            groupToEdit={groupToEdit} 
            onCancel={() => setShowGroupModal(false)} 
            onSaved={() => { setShowGroupModal(false); fetchModifiers() }} 
        />
      )}

      {showCouponModal && (
        <AdminCouponForm 
            couponToEdit={couponToEdit} 
            onCancel={() => setShowCouponModal(false)} 
            onSaved={() => { setShowCouponModal(false); fetchCoupons() }} 
        />
      )}

      {showBannerModal && (
        <AdminBannerForm 
            onCancel={() => setShowBannerModal(false)} 
            onSaved={() => { setShowBannerModal(false); fetchBanners() }} 
        />
      )}

    </div>
  )
}

function LoginScreen({ email, setEmail, password, setPassword, handleLogin, loading }) {
  return <div className="min-h-screen bg-black flex items-center justify-center p-4"><div className="bg-gray-900 border border-gray-800 p-8 rounded-2xl w-full max-w-sm shadow-2xl"><h1 className="text-3xl font-black text-center mb-6 text-white italic">AMERICAN <span className="text-red-600">LOGIN</span></h1><form onSubmit={handleLogin} className="space-y-4"><input type="email" placeholder="Email" className="w-full p-3 bg-black border border-gray-700 rounded-xl text-white outline-none focus:border-red-600 transition" value={email} onChange={e => setEmail(e.target.value)} /><input type="password" placeholder="Pass" className="w-full p-3 bg-black border border-gray-700 rounded-xl text-white outline-none focus:border-red-600 transition" value={password} onChange={e => setPassword(e.target.value)} /><button disabled={loading} className="w-full bg-red-600 text-white py-3 rounded-xl font-bold hover:bg-red-700 transition shadow-lg shadow-red-900/20">{loading ? '...' : 'ENTRAR'}</button></form></div></div>
}