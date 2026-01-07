'use client'
import { useState } from 'react'
import { useCart } from '../store/useCart'
import { supabase } from '../lib/supabase'
import { X, Loader2, MapPin, Store, Search, Trash2, Ticket, CreditCard, ChevronDown } from 'lucide-react'
import dynamic from 'next/dynamic'

// --- 🛵 CONFIGURACIÓN DE ZONAS Y PRECIOS ---
const DELIVERY_ZONES = [
  { id: 1, name: 'Casco Céntrico / 4 Avenidas', price: 1500 },
  { id: 2, name: 'Barrio La Chacarita / Villa Cubas', price: 2000 },
  { id: 3, name: 'Banda de Varela', price: 2500 },
  { id: 4, name: 'Valle Viejo / San Isidro', price: 3000 },
  { id: 5, name: 'Fray Mamerto Esquiú', price: 3500 },
]

// Carga dinámica del mapa
const MapPicker = dynamic(() => import('./MapPicker'), { 
  ssr: false,
  loading: () => <div className="h-48 bg-gray-800 animate-pulse rounded-xl flex items-center justify-center text-gray-500">Cargando mapa...</div>
})

export default function CartModal({ isOpen, onClose }) {
  const { cart, getTotal, clearCart, removeFromCart } = useCart()
  
  // Estados del Formulario
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [deliveryType, setDeliveryType] = useState('delivery')
  const [address, setAddress] = useState('')
  const [selectedZone, setSelectedZone] = useState(DELIVERY_ZONES[0]) 

  // Estados de Pago y UI
  const [couponCode, setCouponCode] = useState('')
  const [discount, setDiscount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMP, setLoadingMP] = useState(false) 
  const [couponMsg, setCouponMsg] = useState('')
  
  // Mapa
  const [coords, setCoords] = useState(null)
  const [forcedCoords, setForcedCoords] = useState(null)
  const [searchingMap, setSearchingMap] = useState(false)

  if (!isOpen) return null

  // --- CÁLCULOS ---
  const subtotal = getTotal()
  const currentDeliveryCost = deliveryType === 'delivery' ? selectedZone.price : 0 
  const total = Math.max(0, subtotal - discount + currentDeliveryCost)

  // --- BUSCADOR DE DIRECCIÓN ---
  const handleSearchAddress = async () => {
    if (!address) return
    setSearchingMap(true)
    try {
      const query = `${address}, San Fernando del Valle de Catamarca, Argentina`
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`)
      const data = await response.json()

      if (data && data.length > 0) {
        const { lat, lon } = data[0]
        const newCoords = { lat: parseFloat(lat), lng: parseFloat(lon) }
        setForcedCoords(newCoords)
        setCoords(newCoords)
      } else {
        alert('📍 No encontramos esa dirección. Intenta mover el pin manualmente en el mapa.')
      }
    } catch (error) {
      console.error(error)
      alert('Error buscando dirección')
    }
    setSearchingMap(false)
  }

  // --- HELPER: INCREMENTAR USO DE CUPÓN ---
  const updateCouponUsage = async () => {
    if (discount > 0 && couponCode) {
        const { data: currentData } = await supabase.from('coupons').select('times_used').eq('code', couponCode.toUpperCase()).single()
        if (currentData) {
            await supabase.from('coupons').update({ times_used: currentData.times_used + 1 }).eq('code', couponCode.toUpperCase())
        }
    }
  }

  // --- CUPONES ---
  const handleApplyCoupon = async () => {
    if (!couponCode) return
    setLoading(true)
    
    // 1. Buscar Cupón
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('code', couponCode.toUpperCase())
      .eq('is_active', true)
      .single()
    
    setLoading(false)

    if (error || !data) {
      setCouponMsg('❌ Cupón inválido')
      setDiscount(0)
      return
    }

    // 2. Validar Fecha Vencimiento
    if (data.expires_at && new Date() > new Date(data.expires_at)) {
        setCouponMsg('⚠️ Este cupón ha vencido')
        setDiscount(0)
        return
    }

    // 3. Validar Límite de Usos
    if (data.usage_limit && data.times_used >= data.usage_limit) {
        setCouponMsg('⚠️ Este cupón se ha agotado')
        setDiscount(0)
        return
    }

    // 4. Aplicar Descuento
    let discountValue = data.discount_type === 'percent' ? (subtotal * data.value) / 100 : data.value
    setDiscount(discountValue)
    setCouponMsg(`✅ Descuento aplicado: -$${discountValue}`)
  }

  // --- HELPER PARA EXTRAS ---
  const getOptionsString = (item) => {
    return item.selectedOptions && item.selectedOptions.length > 0
        ? item.selectedOptions.map(o => o.name).join(', ')
        : '';
  }

  // --- PAGAR CON MERCADO PAGO ---
  const handleMercadoPago = async () => {
    if (!name || !phone) return alert('⚠️ Completa tu Nombre y Teléfono')
    if (deliveryType === 'delivery' && !address) return alert('⚠️ Escribe tu dirección')

    setLoadingMP(true)
    try {
        const response = await fetch('/api/mercadopago', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                items: cart,
                customer_data: { name, phone, deliveryCost: currentDeliveryCost }
            }) 
        });
        const data = await response.json();

        if (data.url) {
            const { data: order, error: orderError } = await supabase.from('orders').insert({
                customer_name: name,
                customer_phone: phone,
                customer_address: deliveryType === 'delivery' ? `(${selectedZone.name}) ${address}` : 'Retiro en Local',
                total: total,
                status: 'pending_payment',
            }).select().single()

            if (orderError) throw orderError

            const orderItems = cart.map(item => ({
                order_id: order.id,
                product_name: item.name,
                quantity: item.quantity,
                price: item.price,
                options: getOptionsString(item)
            }))
            await supabase.from('order_items').insert(orderItems)
            await updateCouponUsage()

            window.location.href = data.url;
        } else {
            alert("Error generando pago");
        }
    } catch (error) {
        console.error(error);
        alert("Error de conexión");
    }
    setLoadingMP(false)
  }

  // --- ENVIAR PEDIDO WHATSAPP ---
  const handleCheckout = async () => {
    if (!name || !phone) return alert('⚠️ Completa Nombre y Teléfono')
    if (deliveryType === 'delivery' && !address) return alert('⚠️ Escribe tu dirección')
    
    setLoading(true)

    // 1. Crear Orden
    const { data: order, error } = await supabase.from('orders').insert({
        customer_name: name,
        customer_phone: phone,
        customer_address: deliveryType === 'delivery' ? `(${selectedZone.name}) ${address}` : 'Retiro en Local',
        total: total,
        status: 'pending',
      }).select().single()

    if (error) {
      alert('Error al crear pedido')
      setLoading(false)
      return
    }

    // 2. Guardar Items
    const orderItems = cart.map(item => ({
      order_id: order.id,
      product_name: item.name,
      quantity: item.quantity,
      price: item.price,
      options: getOptionsString(item)
    }))
    await supabase.from('order_items').insert(orderItems)

    // 3. Actualizar Cupón
    await updateCouponUsage()

    // 4. WhatsApp
    const itemsList = cart.map(i => {
        const extras = getOptionsString(i);
        return `▪️ ${i.quantity}x *${i.name}* ${extras ? `_(${extras})_` : ''}`
    }).join('%0A')

    // 🔥 GENERACIÓN DEL LINK DEL MAPA CORREGIDA
    const finalCoords = coords || forcedCoords
    const mapLink = finalCoords ? `https://www.google.com/maps?q=${finalCoords.lat},${finalCoords.lng}` : ''
    
    let message = `Hola American Burger! 🍔%0A%0ASoy *${name}*.%0APedido *%23${order.id}* (%0A`
    
    if (deliveryType === 'delivery') {
        message += `🛵 *ENVÍO A DOMICILIO*`
        message += `%0A🗺️ Zona: *${selectedZone.name}*` 
        message += `%0A📍 Dir: *${address}*`
        if (mapLink) message += `%0A📍 GPS: ${mapLink}`
    } else {
        message += `🏪 *RETIRO EN LOCAL*`
    }

    message += `)%0A%0A${itemsList}%0A%0A`
    
    message += `Subtotal: $${subtotal}%0A`
    if (deliveryType === 'delivery') message += `Envío: $${currentDeliveryCost}%0A`
    if (discount > 0) message += `Descuento: -$${discount}%0A`
    message += `*TOTAL FINAL: $${total}*`

    const cleanPhone = "5493834968345".replace(/\D/g, '')

    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank')
    clearCart()
    onClose()
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 bg-black/90 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm animate-in fade-in">
      <div className="bg-gray-900 w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-800 text-gray-200">
        
        {/* HEADER */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-black text-white italic tracking-tighter">TU CARRITO <span className="text-red-600">FINAL</span></h2>
          <button onClick={onClose} className="p-2 bg-gray-800 rounded-full hover:bg-gray-700 text-white transition">
            <X size={20} />
          </button>
        </div>

        {/* LISTA DE ITEMS */}
        <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
          {cart.length === 0 ? (
            <p className="text-center text-gray-500 py-4">Tu carrito está vacío 😔</p>
          ) : (
            cart.map((item, index) => (
              <div key={item.cartItemId || index} className="flex justify-between items-start bg-black/40 p-3 rounded-xl border border-gray-800">
                <div className="flex gap-3">
                   <div className="text-red-500 font-bold mt-1 min-w-[20px]">{item.quantity}x</div>
                   
                   <div>
                      <p className="font-bold text-white leading-tight">{item.name}</p>
                      
                      {/* EXTRAS */}
                      {item.selectedOptions && item.selectedOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1.5">
                              {item.selectedOptions.map((opt, i) => (
                                  <span key={i} className="text-[10px] bg-[#1f2937] text-gray-200 px-2 py-0.5 rounded border border-gray-600 font-medium">
                                      + {opt.name}
                                  </span>
                              ))}
                          </div>
                      )}
                      
                      <p className="text-yellow-500 font-bold text-sm mt-1">${item.price * item.quantity}</p>
                   </div>
                </div>
                
                <button onClick={() => removeFromCart(item.cartItemId)} className="text-gray-600 hover:text-red-500 p-1">
                   <Trash2 size={16}/>
                </button>
              </div>
            ))
          )}
        </div>

        {/* --- FORMULARIO --- */}
        <div className="space-y-4">
            
            {/* Tipo de Entrega */}
            <div className="flex gap-2 bg-black p-1 rounded-xl border border-gray-800">
                <button onClick={() => setDeliveryType('delivery')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-all ${deliveryType === 'delivery' ? 'bg-red-600 text-white' : 'text-gray-500'}`}><MapPin size={16} className="inline mr-1"/> ENVÍO</button>
                <button onClick={() => setDeliveryType('pickup')} className={`flex-1 py-3 rounded-lg text-sm font-bold transition-all ${deliveryType === 'pickup' ? 'bg-red-600 text-white' : 'text-gray-500'}`}><Store size={16} className="inline mr-1"/> RETIRO</button>
            </div>

            {/* Zonas y Mapa */}
            {deliveryType === 'delivery' && (
                <div className="space-y-3 animate-in fade-in">
                    <div className="relative">
                        <select className="w-full p-3 bg-black border border-gray-700 rounded-xl font-bold text-white outline-none appearance-none focus:border-red-600"
                            onChange={(e) => setSelectedZone(DELIVERY_ZONES.find(z => z.id === parseInt(e.target.value)))}
                            value={selectedZone.id}>
                            {DELIVERY_ZONES.map(z => <option key={z.id} value={z.id}>{z.name} - ${z.price}</option>)}
                        </select>
                        <ChevronDown className="absolute right-4 top-3.5 text-gray-500 pointer-events-none" size={20} />
                    </div>

                    <div className="flex gap-2">
                        <input type="text" placeholder="Calle y Número" className="flex-1 p-3 bg-black border border-gray-700 rounded-xl text-white outline-none focus:border-red-600"
                            value={address} onChange={e => setAddress(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSearchAddress()} />
                        <button onClick={handleSearchAddress} className="bg-gray-800 text-white p-3 rounded-xl border border-gray-700 hover:bg-gray-700">
                            {searchingMap ? <Loader2 className="animate-spin" size={20}/> : <Search size={20} />}
                        </button>
                    </div>

                    <div className="rounded-xl overflow-hidden border border-gray-800 h-40">
                         <MapPicker setLocation={setCoords} forcedCoords={forcedCoords} />
                    </div>
                </div>
            )}

            {/* Datos */}
            <input type="text" placeholder="Tu Nombre" className="w-full p-3 bg-black border border-gray-700 rounded-xl text-white outline-none focus:border-red-600" value={name} onChange={e => setName(e.target.value)} />
            <input type="tel" placeholder="Tu WhatsApp" className="w-full p-3 bg-black border border-gray-700 rounded-xl text-white outline-none focus:border-red-600" value={phone} onChange={e => setPhone(e.target.value)} />
        </div>

        {/* --- TOTALES Y CUPONES --- */}
        <div className="mt-6 pt-4 border-t border-gray-800 space-y-4">
            
            {/* Input Cupón */}
            <div className="flex gap-2">
                <div className="flex-1 relative">
                    <Ticket className="absolute left-3 top-3 text-gray-500" size={18} />
                    <input 
                        type="text" 
                        placeholder="CÓDIGO DE CUPÓN" 
                        className="w-full pl-10 p-3 bg-black border border-gray-700 rounded-xl text-white outline-none uppercase text-sm focus:border-green-600 placeholder-gray-600"
                        value={couponCode}
                        onChange={e => setCouponCode(e.target.value)}
                    />
                </div>
                <button onClick={handleApplyCoupon} className="bg-gray-800 text-gray-300 px-4 rounded-xl font-bold hover:bg-gray-700 text-sm border border-gray-700">
                    APLICAR
                </button>
            </div>
            {couponMsg && <p className={`text-xs text-center font-bold ${discount > 0 ? 'text-green-500' : 'text-red-500'}`}>{couponMsg}</p>}

            {/* Desglose */}
            <div className="space-y-1">
                <div className="flex justify-between text-gray-400 text-sm"><span>Subtotal</span><span>${subtotal}</span></div>
                {deliveryType === 'delivery' && (
                    <div className="flex justify-between text-gray-400 text-sm"><span>Envío</span><span>${currentDeliveryCost}</span></div>
                )}
                {discount > 0 && (
                    <div className="flex justify-between text-green-500 font-bold text-sm"><span>Descuento</span><span>-${discount}</span></div>
                )}
                <div className="flex justify-between text-2xl font-black text-white pt-2">
                    <span>TOTAL</span>
                    <span className="text-yellow-500">${total}</span>
                </div>
            </div>

            {/* Botones */}
            <div className="space-y-3">
                <button onClick={handleMercadoPago} disabled={loadingMP || loading || cart.length === 0} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 hover:bg-blue-500 disabled:opacity-50 transition-all">
                    {loadingMP ? <Loader2 className="animate-spin"/> : <><CreditCard size={20}/> PAGAR CON MERCADO PAGO</>}
                </button>

                <button onClick={handleCheckout} disabled={loading || loadingMP || cart.length === 0} className="w-full bg-green-600 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 hover:bg-green-500 disabled:opacity-50 transition-all">
                    {loading ? <Loader2 className="animate-spin"/> : 'ENVIAR PEDIDO A WHATSAPP'}
                </button>
            </div>
        </div>

      </div>
    </div>
  )
}