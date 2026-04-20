"use client";

import { useAuth } from '@/context/AuthContext';
import { useState } from 'react';
import { Bug, X } from 'lucide-react';


export default function DebugUserInfo() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  // Only show in development
  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  return (
    <>
      {/* Debug Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-4 right-4 z-9999 p-3 bg-purple-600 text-white rounded-full shadow-lg hover:bg-purple-700 transition-colors"
        title="Debug User Info"
      >
        <Bug size={20} />
      </button>

      {/* Debug Panel */}
      {isOpen && (
        <div className="fixed bottom-20 right-4 z-9999 w-96 bg-white border-2 border-purple-600 rounded-xl shadow-2xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-purple-600 flex items-center space-x-2">
              <Bug size={18} />
              <span>Debug: User State</span>
            </h3>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-3 text-sm font-mono">
            <div>
              <div className="font-bold text-gray-700">Loading:</div>
              <div className={`p-2 rounded ${isLoading ? 'bg-yellow-100' : 'bg-green-100'}`}>
                {isLoading ? 'true' : 'false'}
              </div>
            </div>

            <div>
              <div className="font-bold text-gray-700">Authenticated:</div>
              <div className={`p-2 rounded ${isAuthenticated ? 'bg-green-100' : 'bg-red-100'}`}>
                {isAuthenticated ? 'true' : 'false'}
              </div>
            </div>

            <div>
              <div className="font-bold text-gray-700">User Object:</div>
              <pre className="p-2 bg-gray-100 rounded text-xs overflow-auto max-h-40">
                {JSON.stringify(user, null, 2)}
              </pre>
            </div>

            <div>
              <div className="font-bold text-gray-700">Token:</div>
              <div className="p-2 bg-gray-100 rounded text-xs overflow-auto">
                {typeof window !== 'undefined' ? localStorage.getItem('token')?.substring(0, 50) + '...' : 'N/A'}
              </div>
            </div>

            <div>
              <div className="font-bold text-gray-700">User Role:</div>
              <div className={`p-2 rounded font-bold ${
                user?.role === 'admin' ? 'bg-red-100 text-red-700' :
                user?.role === 'publisher' ? 'bg-blue-100 text-blue-700' :
                user?.role === 'uploader' ? 'bg-green-100 text-green-700' :
                'bg-gray-100 text-gray-700'
              }`}>
                {user?.role || 'undefined'}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-200 text-xs text-gray-500">
            💡 This panel only shows in development mode
          </div>
        </div>
      )}
    </>
  );
}