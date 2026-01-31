import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';

export default function RegisterPatientModal({ onClose, onSubmit, hospitals }) {
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        age: '',
        gender: '',
        kidneyFunction: 'NORMAL',
        liverFunction: 'NORMAL',
        currentLocation: ''
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit(formData);
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
                {/* Header */}
                <div className="p-6 border-b border-tan/30 flex items-center justify-between bg-sand/20">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-navy rounded-full">
                            <UserPlus size={24} className="text-white" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-gray-900">Register New Patient</h2>
                            <p className="text-sm text-gray-500">Add a patient to the system</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full">
                        <X size={20} className="text-gray-400" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
                    <div className="grid grid-cols-2 gap-4">
                        {/* Name */}
                        <div className="col-span-2">
                            <label className="block text-sm font-bold text-gray-700 mb-2">Full Name *</label>
                            <input
                                type="text"
                                name="name"
                                required
                                value={formData.name}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                                placeholder="John Doe"
                            />
                        </div>

                        {/* Email */}
                        <div className="col-span-2">
                            <label className="block text-sm font-bold text-gray-700 mb-2">Email *</label>
                            <input
                                type="email"
                                name="email"
                                required
                                value={formData.email}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                                placeholder="patient@example.com"
                            />
                        </div>

                        {/* Password */}
                        <div className="col-span-2">
                            <label className="block text-sm font-bold text-gray-700 mb-2">Password *</label>
                            <input
                                type="password"
                                name="password"
                                required
                                value={formData.password}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                                placeholder="••••••••"
                            />
                        </div>

                        {/* Age */}
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">Age *</label>
                            <input
                                type="number"
                                name="age"
                                required
                                min="1"
                                max="120"
                                value={formData.age}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                                placeholder="25"
                            />
                        </div>

                        {/* Gender */}
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">Gender *</label>
                            <select
                                name="gender"
                                required
                                value={formData.gender}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                            >
                                <option value="">Select...</option>
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>

                        {/* Kidney Function */}
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">Kidney Function</label>
                            <select
                                name="kidneyFunction"
                                value={formData.kidneyFunction}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                            >
                                <option value="NORMAL">Normal</option>
                                <option value="MILD">Mild Impairment</option>
                                <option value="MODERATE">Moderate Impairment</option>
                                <option value="SEVERE">Severe Impairment</option>
                            </select>
                        </div>

                        {/* Liver Function */}
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">Liver Function</label>
                            <select
                                name="liverFunction"
                                value={formData.liverFunction}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                            >
                                <option value="NORMAL">Normal</option>
                                <option value="MILD">Mild Impairment</option>
                                <option value="MODERATE">Moderate Impairment</option>
                                <option value="SEVERE">Severe Impairment</option>
                            </select>
                        </div>

                        {/* Hospital */}
                        <div className="col-span-2">
                            <label className="block text-sm font-bold text-gray-700 mb-2">Current Hospital *</label>
                            <select
                                name="currentLocation"
                                required
                                value={formData.currentLocation}
                                onChange={handleChange}
                                className="w-full p-3 border border-tan/30 rounded-xl focus:ring-2 focus:ring-coastal outline-none bg-white"
                            >
                                <option value="">Select Hospital...</option>
                                {hospitals.map((hospital, index) => (
                                    <option key={index} value={hospital.name || hospital}>
                                        {hospital.name || hospital}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </form>

                {/* Footer */}
                <div className="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-6 py-2.5 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-all"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        onClick={handleSubmit}
                        className="px-6 py-2.5 bg-navy text-white font-bold rounded-xl hover:bg-navy/90 shadow-lg shadow-navy/20 transition-all transform active:scale-95 flex items-center gap-2"
                    >
                        <UserPlus size={18} />
                        Register Patient
                    </button>
                </div>
            </div>
        </div>
    );
}
