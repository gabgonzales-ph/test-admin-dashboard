"use client"

import React, { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Code,
  Link,
  Image as ImageIcon,
  Quote,
  Eye,
  EyeOff,
  Upload
} from 'lucide-react';

// Dynamically import the markdown editor to avoid SSR issues
const MDEditor = dynamic(
  () => import('@uiw/react-md-editor').then((mod) => mod.default),
  { ssr: false }
);

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  onImageUpload?: (file: File) => Promise<string>;
  placeholder?: string;
  height?: number;
}

export default function MarkdownEditor({
  value,
  onChange,
  onImageUpload,
  placeholder = "Write your article content here...",
  height = 500
}: MarkdownEditorProps) {
  const [showPreview, setShowPreview] = useState(true);
  const [uploading, setUploading] = useState(false);

  const insertMarkdown = useCallback((before: string, after: string = '', placeholder: string = '') => {
    const textarea = document.querySelector('.w-md-editor-text-input') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = value.substring(start, end);
    const textToInsert = selectedText || placeholder;

    const newValue =
      value.substring(0, start) +
      before +
      textToInsert +
      after +
      value.substring(end);

    onChange(newValue);

    setTimeout(() => {
      textarea.focus();
      const newPosition = start + before.length + textToInsert.length;
      textarea.setSelectionRange(newPosition, newPosition);
    }, 0);
  }, [value, onChange]);

  const handleBold = () => insertMarkdown('**', '**', 'bold text');
  const handleItalic = () => insertMarkdown('*', '*', 'italic text');
  const handleStrikethrough = () => insertMarkdown('~~', '~~', 'strikethrough text');
  const handleH1 = () => insertMarkdown('\n# ', '', 'Heading 1');
  const handleH2 = () => insertMarkdown('\n## ', '', 'Heading 2');
  const handleH3 = () => insertMarkdown('\n### ', '', 'Heading 3');
  const handleUnorderedList = () => insertMarkdown('\n- ', '', 'list item');
  const handleOrderedList = () => insertMarkdown('\n1. ', '', 'list item');
  const handleCode = () => insertMarkdown('\n```\n', '\n```\n', 'code here');
  const handleLink = () => insertMarkdown('[', '](https://)', 'link text');
  const handleQuote = () => insertMarkdown('\n> ', '', 'quote');

  const handleImageUploadClick = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';

    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      if (!onImageUpload) {
        alert('Image upload handler not configured');
        return;
      }

      try {
        setUploading(true);
        const imageUrl = await onImageUpload(file);
        insertMarkdown(`\n![${file.name}](${imageUrl})\n`, '');
      } catch (error) {
        console.error('Image upload failed:', error);
        alert('Failed to upload image. Please try again.');
      } finally {
        setUploading(false);
      }
    };

    input.click();
  };

  const CustomToolbar = () => (
    <div className="flex items-center gap-1 p-2 bg-gray-50 border-b border-gray-200 rounded-t-lg flex-wrap">
      {/* Headings */}
      <div className="flex items-center gap-1 pr-2 border-r border-gray-200">
        <ToolbarButton onClick={handleH1} icon={<Heading1 className="w-4 h-4" />} title="Heading 1" />
        <ToolbarButton onClick={handleH2} icon={<Heading2 className="w-4 h-4" />} title="Heading 2" />
        <ToolbarButton onClick={handleH3} icon={<Heading3 className="w-4 h-4" />} title="Heading 3" />
      </div>

      {/* Text formatting */}
      <div className="flex items-center gap-1 pr-2 border-r border-gray-200">
        <ToolbarButton onClick={handleBold} icon={<Bold className="w-4 h-4" />} title="Bold" />
        <ToolbarButton onClick={handleItalic} icon={<Italic className="w-4 h-4" />} title="Italic" />
        <ToolbarButton onClick={handleStrikethrough} icon={<Strikethrough className="w-4 h-4" />} title="Strikethrough" />
      </div>

      {/* Lists */}
      <div className="flex items-center gap-1 pr-2 border-r border-gray-200">
        <ToolbarButton onClick={handleUnorderedList} icon={<List className="w-4 h-4" />} title="Unordered List" />
        <ToolbarButton onClick={handleOrderedList} icon={<ListOrdered className="w-4 h-4" />} title="Ordered List" />
      </div>

      {/* Code & Quote */}
      <div className="flex items-center gap-1 pr-2 border-r border-gray-200">
        <ToolbarButton onClick={handleCode} icon={<Code className="w-4 h-4" />} title="Code Block" />
        <ToolbarButton onClick={handleQuote} icon={<Quote className="w-4 h-4" />} title="Quote" />
      </div>

      {/* Links & Images */}
      <div className="flex items-center gap-1 pr-2 border-r border-gray-200">
        <ToolbarButton onClick={handleLink} icon={<Link className="w-4 h-4" />} title="Insert Link" />
        <ToolbarButton
          onClick={handleImageUploadClick}
          icon={uploading ? <Upload className="w-4 h-4 animate-pulse" /> : <ImageIcon className="w-4 h-4" />}
          title="Upload Image"
          disabled={uploading}
        />
      </div>

      {/* Preview toggle */}
      <div className="flex items-center gap-1 ml-auto">
        <ToolbarButton
          onClick={() => setShowPreview(!showPreview)}
          icon={showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          title={showPreview ? "Hide Preview" : "Show Preview"}
          active={showPreview}
        />
      </div>
    </div>
  );

  return (
    <div className="markdown-editor-wrapper">
      <CustomToolbar />
      <div data-color-mode="light">
        <MDEditor
          value={value}
          onChange={(val) => onChange(val || '')}
          height={height}
          preview={showPreview ? 'live' : 'edit'}
          hideToolbar={true}
          textareaProps={{
            placeholder: placeholder
          }}
          previewOptions={{
            rehypePlugins: [],
          }}
        />
      </div>
      <style jsx global>{`
        .markdown-editor-wrapper {
          border: 1px solid #d1d5db;
          border-radius: 0.75rem;
          overflow: hidden;
        }
        .w-md-editor {
          border: none !important;
          box-shadow: none !important;
          border-radius: 0 !important;
        }
        .w-md-editor-toolbar {
          display: none !important;
        }
        .w-md-editor-content {
          background: white !important;
        }
        .w-md-editor-text-pre,
        .w-md-editor-text-input {
          font-size: 14px !important;
          line-height: 1.6 !important;
        }
        .wmde-markdown {
          background: white !important;
          font-size: 14px !important;
        }
      `}</style>
    </div>
  );
}

interface ToolbarButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  active?: boolean;
  disabled?: boolean;
}

function ToolbarButton({ onClick, icon, title, active = false, disabled = false }: ToolbarButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`p-2 rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        active 
          ? 'bg-emerald-100 text-emerald-700' 
          : 'bg-transparent text-gray-600 hover:bg-gray-200'
      }`}
    >
      {icon}
    </button>
  );
}