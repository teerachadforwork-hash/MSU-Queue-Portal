import Image from 'next/image'

export default function Logo() {
  return (
    <span className='brand-logo'>
      <Image src='/images/msu-secondary-logo.png' alt='มหาวิทยาลัยมหาสารคาม' width={877} height={418} />
    </span>
  )
}
