'use client'
import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
// 🔥 AQUÍ FALTABA "Layers" EN EL IMPORT
import { Save, X, Loader2, Image as ImageIcon, Layers } from 'lucide-react'

export default function AdminProductForm({ productToEdit, onCancel, onSaved }) {
  const [loading, setLoading] = useState(false)
  
  // Datos del Producto
  const [name, setName] = useState(productToEdit?.name || '')
  const [description, setDescription] = useState(productToEdit?.description || '')
  const [price, setPrice] = useState(productToEdit?.price || '')
  const [categoryId, setCategoryId] = useState(productToEdit?.category_id || '')
  const [imageUrl, setImageUrl] = useState(productToEdit?.image_url || '')
  const [isActive, setIsActive] = useState(productToEdit?.is_active ?? true)

  // Datos de Relaciones
  const [categories, setCategories] = useState([])
  const [allGroups, setAllGroups] = useState([])           
  const [selectedGroupIds, setSelectedGroupIds] = useState([]) 

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    // 1. Cargar Categorías
    const { data: cats } = await supabase.from('categories').select('*').order('id')
    if (cats) setCategories(cats)

    // 2. Cargar TODOS los Grupos de Extras
    const { data: groups } = await supabase.from('modifier_groups').select('*').order('id')
    if (groups) setAllGroups(groups)

    // 3. Si es edición, cargar los extras que ya tiene
    if (productToEdit) {
      const { data: relations } = await supabase
        .from('product_modifiers')
        .select('group_id')
        .eq('product_id', productToEdit.id)
      
      if (relations) {
        setSelectedGroupIds(relations.map(r => r.group_id))
      }
    }
  }

  const toggleGroup = (groupId) => {
    setSelectedGroupIds(prev => 
      prev.includes(groupId) 
        ? prev.filter(id => id !== groupId) 
        : [...prev, groupId]
    )
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      const productData = {
        name,
        description,
        price: parseFloat(price),
        category_id: parseInt(categoryId),
        image_url: imageUrl,
        is_active: isActive
      }

      let productId = productToEdit?.id

      // A. GUARDAR PRODUCTO
      if (productToEdit) {
        const { error } = await supabase.from('products').update(productData).eq('id', productId)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('products').insert(productData).select().single()
        if (error) throw error
        productId = data.id
      }

      // B. ACTUALIZAR RELACIONES (EXTRAS)
      // 1. Borrar anteriores
      await supabase.from('product_modifiers').delete().eq('product_id', productId)

      // 2. Insertar nuevas
      if (selectedGroupIds.length > 0) {
        const relations = selectedGroupIds.map(groupId => ({
          product_id: productId,
          group_id: groupId
        }))
        const { error: relError } = await supabase.from('product_modifiers').insert(relations)
        if (relError) throw relError
      }

      onSaved() // Cerrar y recargar

    } catch (error) {
      console.error(error)
      alert('Error guardando: ' + error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleImageUpload = async (e) => {
    if (!e.target.files || e.target.files.length === 0) return
    const file = e.target.files[0]
    const fileExt = file.name.split('.').pop()
    const fileName = `${Math.random()}.${fileExt}`
    const filePath = `${fileName}`

    const { error: uploadError } = await supabase.storage.from('menu-images').upload(filePath, file)
    if (uploadError) return alert('Error subiendo imagen')

    const { data } = supabase.storage.from('menu-images').getPublicUrl(filePath)
    setImageUrl(data.publicUrl)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-gray-900 w-full max-w-2xl rounded-2xl border border-gray-800 shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-800">
          <h2 className="text-xl font-bold text-white">
            {productToEdit ? '✏️ Editar Producto' : '🍔 Nuevo Producto'}
          </h2>
          <button onClick={onCancel} className="text-gray-400 hover:text-white">
            <X />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase">Nombre</label>
                <input required type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg p-3 text-white focus:border-red-500 outline-none" />
            </div>
            <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase">Precio</label>
                <input required type="number" value={price} onChange={e => setPrice(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg p-3 text-white focus:border-red-500 outline-none" />
            </div>
          </div>

          <div className="space-y-2">
             <label className="text-xs font-bold text-gray-400 uppercase">Descripción</label>
             <textarea rows="2" value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg p-3 text-white focus:border-red-500 outline-none" />
          </div>

          <div className="space-y-2">
             <label className="text-xs font-bold text-gray-400 uppercase">Imagen</label>
             <div className="flex gap-2">
                <div className="relative overflow-hidden bg-black p-3 rounded-lg border border-gray-700 text-gray-500 hover:text-white hover:border-gray-500 cursor-pointer w-full flex items-center gap-2">
                    <ImageIcon size={20}/> <span>{imageUrl ? 'Imagen Cargada (Cambiar)' : 'Subir Imagen'}</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
                </div>
             </div>
             {imageUrl && <p className="text-xs text-green-500 truncate">{imageUrl}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase">Categoría</label>
                <select required value={categoryId} onChange={e => setCategoryId(e.target.value)} className="w-full bg-black border border-gray-700 rounded-lg p-3 text-white focus:border-red-500 outline-none">
                    <option value="">-- Seleccionar --</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
             </div>
             
             <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase">Estado</label>
                <div className="flex items-center gap-3 bg-black border border-gray-700 p-3 rounded-lg h-[46px]">
                    <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="w-5 h-5 accent-red-600 cursor-pointer" />
                    <span className={isActive ? "text-white font-bold text-sm" : "text-gray-500 text-sm"}>{isActive ? "Visible" : "Oculto"}</span>
                </div>
             </div>
          </div>

          {/* SECCIÓN DE EXTRAS */}
          <div className="border-t border-gray-800 pt-6">
            <h3 className="font-bold text-white mb-2 flex items-center gap-2"><Layers size={18}/> Grupos de Extras</h3>
            <p className="text-sm text-gray-500 mb-4">Marca qué opciones puede elegir el cliente con este producto.</p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allGroups.map(group => {
                    const isSelected = selectedGroupIds.includes(group.id)
                    return (
                        <div 
                            key={group.id} 
                            onClick={() => toggleGroup(group.id)}
                            className={`cursor-pointer p-3 rounded-lg border flex items-center justify-between transition-all ${isSelected ? 'bg-red-900/20 border-red-500' : 'bg-black border-gray-700 hover:border-gray-500'}`}
                        >
                            <div>
                                <div className={`font-bold text-sm ${isSelected ? 'text-red-400' : 'text-gray-300'}`}>{group.name}</div>
                                <div className="text-[10px] text-gray-500">
                                    {group.min_selection === 1 && group.max_selection === 1 ? 'Selección Única' : 'Múltiple'}
                                </div>
                            </div>
                            <div className={`w-5 h-5 rounded border flex items-center justify-center ${isSelected ? 'bg-red-600 border-red-600' : 'border-gray-500'}`}>
                                {isSelected && <span className="text-white text-xs">✓</span>}
                            </div>
                        </div>
                    )
                })}
            </div>
          </div>

        </form>

        <div className="p-6 border-t border-gray-800 flex justify-end gap-3">
          <button onClick={onCancel} className="px-6 py-3 rounded-xl font-bold text-gray-400 hover:bg-gray-800 transition">Cancelar</button>
          <button 
            onClick={handleSave} 
            disabled={loading}
            className="px-6 py-3 rounded-xl font-bold bg-red-600 text-white hover:bg-red-500 transition shadow-lg shadow-red-900/20 flex items-center gap-2"
          >
            {loading ? <Loader2 className="animate-spin"/> : <><Save size={20}/> Guardar</>}
          </button>
        </div>

      </div>
    </div>
  )
}