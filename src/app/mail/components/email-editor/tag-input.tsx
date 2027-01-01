import React, { useState } from 'react';
import Avatar from 'react-avatar';
import Select from 'react-select';

type TagInputProps = {
    suggestions: string[];
    defaultValues?: { label: string, value: string }[];
    placeholder: string;
    label: string;

    onChange: (values: { label: string, value: string }[]) => void;
    value: { label: string, value: string }[];
};

const TagInput: React.FC<TagInputProps> = ({ suggestions, defaultValues = [], label, onChange, value }) => {
    const [input, setInput] = useState('');

    // Labels stay plain text: they are saved in drafts and sent as the recipient's
    // name. The avatar is only drawn on screen, by formatOptionLabel.
    const typed = input.trim();
    const addresses = typed && !suggestions.includes(typed) ? [...suggestions, typed] : suggestions;
    const options = addresses.map((address) => ({ label: address, value: address }));

    return <div className="border rounded-md flex items-center">
        <span className='ml-3 text-sm text-gray-500'>{label}</span>
        <Select<{ label: string, value: string }, true>
            value={value}
            onChange={(tags) => onChange([...tags])}
            className='w-full flex-1'
            isMulti
            onInputChange={setInput}
            defaultValue={defaultValues}
            placeholder={''}
            options={options}
            formatOptionLabel={({ label }) => (
                <span className='flex items-center gap-2'>
                    <Avatar name={label} size='25' textSizeRatio={2} round={true} />
                    {label}
                </span>
            )}
            classNames={{
                control: () => {
                    return 'border-none! outline-hidden! ring-0! shadow-none! focus:border-none focus:outline-hidden focus:ring-0 focus:shadow-none dark:bg-transparent'
                },
                multiValue: () => {
                    return 'dark:bg-gray-700!'
                },
                multiValueLabel: () => {
                    return 'dark:text-white dark:bg-gray-700 rounded-md'
                }
            }}
            classNamePrefix="select"
        />
    </div>
};

export default TagInput;
