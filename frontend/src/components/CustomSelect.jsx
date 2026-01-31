import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Building2 } from 'lucide-react';

export default function CustomSelect({ options, value, onChange, placeholder, icon: Icon }) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    const selectedOption = options.find(opt => opt.value === value);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative" ref={dropdownRef}>
            {Icon && (
                <Icon
                    className="absolute left-4 top-1/2 transform -translate-y-1/2 text-navy/40 z-10"
                    size={18}
                />
            )}

            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`w-full text-left bg-white shadow-sm rounded-full py-3.5 pr-10 focus:outline-none focus:ring-2 focus:ring-coastal transition-all font-medium text-navy text-sm ${Icon ? 'pl-12' : 'pl-4'}`}
            >
                <span className="truncate block">
                    {selectedOption ? selectedOption.label : placeholder}
                </span>
            </button>

            <ChevronDown
                className={`absolute right-4 top-1/2 transform -translate-y-1/2 text-navy/40 pointer-events-none transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                size={18}
            />

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl shadow-navy/10 border border-tan/30 overflow-hidden z-50 animate-fade-in">
                    <div className="max-h-60 overflow-y-auto custom-scrollbar p-1">
                        {options.map((option) => (
                            <button
                                key={option.value}
                                onClick={() => {
                                    onChange(option.value);
                                    setIsOpen(false);
                                }}
                                className={`w-full text-left px-4 py-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors ${value === option.value
                                    ? 'bg-coastal/30 text-navy'
                                    : 'text-navy/70 hover:bg-sand/30 hover:text-navy'
                                    }`}
                            >
                                <span>{option.label}</span>
                                {value === option.value && <Check size={16} className="text-navy" />}
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
