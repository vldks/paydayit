"use client";

import { AddServiceForm } from "@/components/AddServiceForm";
import { useRouter } from "next/navigation";

export default function AddServicePage() {
    const router = useRouter();

    return (
        <div className="app-page">
            <AddServiceForm
                onCancel={() => router.push('/')}
                onSuccess={() => router.push('/')}
            />
        </div>
    );
}
