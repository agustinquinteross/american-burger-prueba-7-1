import { useState, useMemo, useEffect } from 'react';
import { X, Check } from 'lucide-react';

export default function ProductModal({ product, isOpen, onClose, onAddToCart }) {
  const [selectedOptions, setSelectedOptions] = useState({});
  const [qty, setQty] = useState(1);

  // 1. useEffect: Reiniciar estado al abrir/cambiar producto
  useEffect(() => {
    if (isOpen) {
      setSelectedOptions({});
      setQty(1);
    }
  }, [isOpen, product]);

  const groups = product?.modifiers || [];

  // 3. useMemo: Calcular precio
  const unitPrice = useMemo(() => {
    if (!product) return 0;

    let extraCost = 0;
    groups.forEach(group => {
      const options = group.modifier_options || [];
      options.forEach(opt => {
        if (selectedOptions[opt.id]) {
          extraCost += Number(opt.price);
        }
      });
    });
    return Number(product.price) + extraCost;
  }, [product, selectedOptions, groups]);

  if (!isOpen || !product) return null;

  // 4. Handlers
  const handleToggleOption = (group, option) => {
    if (group.min_selection === 1 && group.max_selection === 1) {
      const newSelection = { ...selectedOptions };
      group.modifier_options.forEach(o => delete newSelection[o.id]);
      newSelection[option.id] = true;
      setSelectedOptions(newSelection);
    } else {
      setSelectedOptions(prev => {
        const isSelected = !!prev[option.id];
        const currentCount = group.modifier_options.filter(o => prev[o.id]).length;

        if (isSelected) {
          const newState = { ...prev };
          delete newState[option.id];
          return newState;
        } else {
          if (group.max_selection && currentCount >= group.max_selection) {
            return prev;
          }
          return { ...prev, [option.id]: true };
        }
      });
    }
  };

  const handleAddToOrder = () => {
    const missingRequired = groups.filter(g => {
      if (g.min_selection > 0) {
        const count = g.modifier_options.filter(o => selectedOptions[o.id]).length;
        return count < g.min_selection;
      }
      return false;
    });

    if (missingRequired.length > 0) {
      alert(`⚠️ Por favor selecciona: ${missingRequired[0].name}`);
      return;
    }

    const optionsList = [];
    groups.forEach(g => {
      g.modifier_options.forEach(o => {
        if (selectedOptions[o.id]) {
          optionsList.push({ name: o.name, price: o.price });
        }
      });
    });

    onAddToCart({
      ...product,
      selectedOptions: optionsList,
      price: unitPrice,
      quantity: qty
    });
    onClose();
  };

  // 5. Renderizado (DARK MODE)
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/90 backdrop-blur-sm animate-in fade-in">
      {/* Fondo del modal ahora es gris oscuro (gray-900) */}
      <div className="bg-gray-900 w-full max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] border border-gray-800 text-gray-200">
        
        {/* Header Imagen */}
        <div className="relative h-48 sm:h-56 bg-gray-800">
           {product.image_url ? (
             <img src={product.image_url} alt={product.name} className="w-full h-full object-cover"/>
           ) : (
             <div className="w-full h-full flex items-center justify-center bg-gray-800 text-gray-600">Sin Imagen</div>
           )}
           <button onClick={onClose} className="absolute top-4 right-4 bg-black/60 hover:bg-black/80 text-white p-2 rounded-full transition border border-gray-700">
             <X size={20}/>
           </button>
        </div>

        {/* Contenido Scrollable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-gray-900 custom-scrollbar">
            {/* Título y Desc */}
            <div>
              <h2 className="text-3xl font-black text-white uppercase italic tracking-tighter">{product.name}</h2>
              <p className="text-gray-400 mt-1">{product.description}</p>
            </div>

            {/* Renderizado de Grupos de Extras */}
            {groups.length > 0 ? (
                groups.map(group => (
                    <div key={group.id} className="bg-black/40 p-4 rounded-xl border border-gray-800">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-gray-200 text-lg">{group.name}</h3>
                            {group.min_selection > 0 && (
                            <span className="text-[10px] bg-red-900/30 text-red-400 px-2 py-1 rounded border border-red-900/50 font-bold uppercase tracking-wide">Obligatorio</span>
                            )}
                            {group.max_selection > 1 && (
                            <span className="text-xs text-gray-500 font-medium">Máx: {group.max_selection}</span>
                            )}
                        </div>

                        <div className="space-y-2">
                            {group.modifier_options?.map(option => {
                                const isSelected = !!selectedOptions[option.id];
                                return (
                                    <div 
                                        key={option.id} 
                                        onClick={() => option.is_available && handleToggleOption(group, option)}
                                        className={`
                                            flex justify-between items-center p-3.5 rounded-lg border cursor-pointer transition-all select-none
                                            ${!option.is_available ? 'opacity-40 grayscale cursor-not-allowed bg-gray-800' : ''}
                                            ${isSelected 
                                                ? 'border-red-600 bg-red-900/10 shadow-[0_0_15px_rgba(220,38,38,0.1)]' 
                                                : 'border-gray-800 bg-gray-900 hover:border-gray-600 hover:bg-gray-800'}
                                        `}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`
                                                w-5 h-5 rounded-full border flex items-center justify-center transition-all
                                                ${isSelected ? 'border-red-500 bg-red-600 text-white' : 'border-gray-600 bg-transparent'}
                                            `}>
                                                {isSelected && <Check size={12} strokeWidth={4} />}
                                            </div>
                                            <span className={`font-medium ${isSelected ? 'text-white' : 'text-gray-300'}`}>
                                                {option.name}
                                            </span>
                                        </div>
                                        <span className={`font-bold ${isSelected ? 'text-white' : 'text-gray-400'}`}>
                                            {Number(option.price) > 0 ? `+$${option.price}` : 'Gratis'}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))
            ) : (
                <p className="text-center text-gray-600 text-sm py-4">Este producto no tiene opciones extra.</p>
            )}
        </div>

        {/* Footer Precio y Botón */}
        <div className="p-4 bg-gray-900 border-t border-gray-800 shadow-[0_-10px_40px_rgba(0,0,0,0.5)] z-10">
            <div className="flex items-center justify-between gap-4">
                
                {/* Selector Cantidad (Dark Mode) */}
                <div className="flex items-center bg-black border border-gray-700 rounded-xl p-1">
                   <button onClick={() => setQty(Math.max(1, qty - 1))} className="w-12 h-12 flex items-center justify-center font-bold text-xl text-gray-400 hover:text-white transition">-</button>
                   <span className="w-8 text-center font-bold text-white text-lg">{qty}</span>
                   <button onClick={() => setQty(qty + 1)} className="w-12 h-12 flex items-center justify-center font-bold text-xl text-gray-400 hover:text-white transition">+</button>
                </div>

                {/* Botón Agregar (Estilo Neon Red) */}
                <button 
                    onClick={handleAddToOrder}
                    className="flex-1 bg-red-600 hover:bg-red-500 text-white font-black py-4 rounded-xl text-lg flex justify-between px-6 shadow-lg shadow-red-900/40 transition-all active:scale-95 border border-red-500"
                >
                    <span>AGREGAR</span>
                    <span>${unitPrice * qty}</span>
                </button>
            </div>
        </div>

      </div>
    </div>
  );
}